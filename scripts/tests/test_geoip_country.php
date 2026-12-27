<?php
// Offline tests for metaserver/geoip_country.php using synthetic MMDB v2 fixtures.
if (PHP_SAPI !== 'cli') exit(2);
require __DIR__ . '/../../metaserver/geoip_country.php';

function mmdbEncodeString(string $s): string {
    $len = strlen($s);
    if ($len < 29) return chr((2 << 5) | $len) . $s;
    return chr((2 << 5) | 29) . chr($len - 29) . $s;
}
function mmdbEncodeUint16(int $v): string {
    if ($v === 0) return chr(5 << 5);
    if ($v < 256) return chr((5 << 5) | 1) . chr($v);
    return chr((5 << 5) | 2) . pack('n', $v);
}
function mmdbEncodeUint32(int $v): string {
    return chr((6 << 5) | 4) . pack('N', $v);
}
function mmdbEncodeMap(array $pairs): string {
    $out = chr((7 << 5) | count($pairs));
    foreach ($pairs as $k => $encodedValue) {
        $out .= mmdbEncodeString((string)$k) . $encodedValue;
    }
    return $out;
}
function mmdbEncodePointer(int $offset): string {
    return chr((1 << 5) | (($offset >> 8) & 0x07)) . chr($offset & 0xff);
}
function packNode(int $left, int $right, int $recordSize): string {
    if ($recordSize === 24) {
        return chr(($left >> 16) & 0xff) . chr(($left >> 8) & 0xff) . chr($left & 0xff)
             . chr(($right >> 16) & 0xff) . chr(($right >> 8) & 0xff) . chr($right & 0xff);
    }
    if ($recordSize === 28) {
        $mid = ((($left >> 24) & 0x0f) << 4) | (($right >> 24) & 0x0f);
        return chr(($left >> 16) & 0xff) . chr(($left >> 8) & 0xff) . chr($left & 0xff)
             . chr($mid)
             . chr(($right >> 16) & 0xff) . chr(($right >> 8) & 0xff) . chr($right & 0xff);
    }
    return pack('NN', $left, $right);
}

/**
 * Build a valid MMDB v2 IPv6 database with exact prefix mappings.
 * $routes: list of [ip_string, prefix_bits, data_record_offset_from_data_section_start]
 */
function buildSyntheticMmdb(array $routes, string $dataSection, int $recordSize = 24): string {
    $nodes = [[0, 0]]; // [left, right], 0 means unset -> replaced by nodeCount (not found)
    $sentinel = -1;
    foreach ($routes as [$ip, $prefixBits, $dataOffset]) {
        $packed = inet_pton($ip);
        if (strlen($packed) === 4) {
            $packed = str_repeat("\x00", 12) . $packed;
            $prefixBits += 96;
        }
        $cur = 0;
        for ($i = 0; $i < $prefixBits; ++$i) {
            $bit = (ord($packed[$i >> 3]) >> (7 - ($i & 7))) & 1;
            if ($i === $prefixBits - 1) {
                $nodes[$cur][$bit] = -1000 - $dataOffset; // marker for data record
            } else {
                if ($nodes[$cur][$bit] <= 0) {
                    $next = count($nodes);
                    $nodes[] = [0, 0];
                    $nodes[$cur][$bit] = $next;
                }
                $cur = $nodes[$cur][$bit];
            }
        }
    }
    $nodeCount = count($nodes);
    $tree = '';
    foreach ($nodes as [$left, $right]) {
        $l = $left === 0 ? $nodeCount : ($left < 0 ? ($nodeCount + 16 + (-$left - 1000)) : $left);
        $r = $right === 0 ? $nodeCount : ($right < 0 ? ($nodeCount + 16 + (-$right - 1000)) : $right);
        $tree .= packNode($l, $r, $recordSize);
    }
    $metadata = mmdbEncodeMap([
        'binary_format_major_version' => mmdbEncodeUint16(2),
        'binary_format_minor_version' => mmdbEncodeUint16(0),
        'ip_version' => mmdbEncodeUint16(6),
        'node_count' => mmdbEncodeUint32($nodeCount),
        'record_size' => mmdbEncodeUint16($recordSize),
    ]);
    return $tree . str_repeat("\x00", 16) . $dataSection . GEOIP_MMDB_METADATA_MARKER . $metadata;
}

// Data section: record 0 = {"country":{"iso_code":"AU"}}, record 1 uses a pointer to key "country"
$auRecord = mmdbEncodeMap(['country' => mmdbEncodeMap(['iso_code' => mmdbEncodeString('AU')])]);
$deOffset = strlen($auRecord);
$deRecord = mmdbEncodeMap(['registered_country' => mmdbEncodeMap(['iso_code' => mmdbEncodeString('de')])]);
$usOffset = $deOffset + strlen($deRecord);
$usRecord = chr((7 << 5) | 1) . mmdbEncodePointer(1) . mmdbEncodeMap(['iso_code' => mmdbEncodeString('US')]);
$dataSection = $auRecord . $deRecord . $usRecord;

$routes = [
    ['1.1.1.0', 24, 0],
    ['8.8.8.0', 24, $usOffset],
    ['fc00:1::', 32, $deOffset],     // ULA private IPv6 -> rejected by public-IP filter
    ['2606:4700::', 32, 0],          // public IPv6 -> AU
    ['2a02:6b8::', 32, $deOffset],   // public IPv6 -> DE (via registered_country, uppercased)
];

$tmpDir = sys_get_temp_dir() . '/geoip-test-' . getmypid();
@mkdir($tmpDir, 0700, true);
try {
    foreach ([24, 28, 32] as $recordSize) {
        $dbPath = "$tmpDir/test-$recordSize.mmdb";
        file_put_contents($dbPath, buildSyntheticMmdb($routes, $dataSection, $recordSize));
        $checks = [
            ['1.1.1.1', 'AU'],
            ['::ffff:1.1.1.1', 'AU'],
            ['8.8.8.8', 'US'],
            ['::ffff:8.8.8.8', 'US'],
            ['2606:4700:4700::1111', 'AU'],
            ['2a02:6b8::feed:0ff', 'DE'],
            ['9.9.9.9', null],              // unmapped
            ['127.0.0.1', null],            // loopback
            ['::ffff:127.0.0.1', null],     // mapped loopback
            ['10.0.0.1', null],             // private
            ['192.168.1.1', null],          // private
            ['::1', null],                  // IPv6 loopback
            ['fc00:1::1', null],            // IPv6 private ULA
            ['fe80::1', null],              // IPv6 link-local
            ['not-an-ip', null],
            ['', null],
        ];
        foreach ($checks as [$ip, $expected]) {
            $actual = geoipCountryCode($ip, $dbPath);
            if ($actual !== $expected) {
                throw new RuntimeException("recordSize=$recordSize ip=$ip expected=" . var_export($expected, true) . " got=" . var_export($actual, true));
            }
        }
    }
    // Missing and corrupt files fail closed to null.
    if (geoipCountryCode('8.8.8.8', "$tmpDir/missing.mmdb") !== null) {
        throw new RuntimeException('Missing DB should return null');
    }
    file_put_contents("$tmpDir/corrupt.mmdb", 'not a valid mmdb file at all');
    if (geoipCountryCode('8.8.8.8', "$tmpDir/corrupt.mmdb") !== null) {
        throw new RuntimeException('Corrupt DB should return null');
    }
    echo "PHP GeoIP MMDB reader tests passed (24/28/32-bit, IPv4, IPv6, ::ffff, pointers, fail-closed)\n";
} finally {
    foreach (glob("$tmpDir/*") ?: [] as $f) @unlink($f);
    @rmdir($tmpDir);
}
