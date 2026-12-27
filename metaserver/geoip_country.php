<?php
/**
 * Minimal read-only MaxMind DB (MMDB v2) country lookup in pure PHP.
 *
 * Reads only the search-tree path and country ISO code for a single IPv4 or IPv6
 * address without loading the database into memory or calling any external service.
 * Fails closed to null if the file is missing, unreadable, corrupt or unmapped.
 */

if (!defined('GEOIP_MMDB_METADATA_MARKER')) {
    define('GEOIP_MMDB_METADATA_MARKER', "\xab\xcd\xefMaxMind.com");
}
if (!defined('GEOIP_MMDB_MAX_METADATA_BYTES')) {
    define('GEOIP_MMDB_MAX_METADATA_BYTES', 128 * 1024);
}
if (!defined('GEOIP_MMDB_DATA_SEPARATOR_BYTES')) {
    define('GEOIP_MMDB_DATA_SEPARATOR_BYTES', 16);
}

final class GeoIpCountryReader {
    /** @var resource */
    private $stream;
    private int $fileSize;
    private int $nodeCount;
    private int $recordSize;
    private int $nodeByteSize;
    private int $searchTreeSize;
    private int $dataSectionStart;
    private int $ipVersion;
    private ?int $ipv4StartNode = null;

    /** @var array<string, array{mtime:int, size:int, reader:?GeoIpCountryReader}> */
    private static array $cache = [];

    private function __construct($stream, int $fileSize, int $nodeCount, int $recordSize, int $ipVersion) {
        $this->stream = $stream;
        $this->fileSize = $fileSize;
        $this->nodeCount = $nodeCount;
        $this->recordSize = $recordSize;
        $this->nodeByteSize = intdiv($recordSize * 2, 8);
        $this->searchTreeSize = $nodeCount * $this->nodeByteSize;
        $this->dataSectionStart = $this->searchTreeSize + GEOIP_MMDB_DATA_SEPARATOR_BYTES;
        $this->ipVersion = $ipVersion;
    }

    public function __destruct() {
        if (is_resource($this->stream)) {
            @fclose($this->stream);
        }
    }

    public static function open(string $path): ?self {
        if ($path === '' || !is_file($path) || !is_readable($path)) {
            return null;
        }
        $stat = @stat($path);
        if (!is_array($stat)) {
            return null;
        }
        $mtime = (int)($stat['mtime'] ?? 0);
        $size = (int)($stat['size'] ?? 0);
        if ($size < 32) {
            return null;
        }
        $cached = self::$cache[$path] ?? null;
        if ($cached !== null && $cached['mtime'] === $mtime && $cached['size'] === $size) {
            return $cached['reader'];
        }
        $reader = self::load($path, $size);
        self::$cache[$path] = ['mtime' => $mtime, 'size' => $size, 'reader' => $reader];
        return $reader;
    }

    private static function load(string $path, int $size): ?self {
        $stream = @fopen($path, 'rb');
        if (!is_resource($stream)) {
            return null;
        }
        $tailLength = min($size, GEOIP_MMDB_MAX_METADATA_BYTES);
        $tailOffset = $size - $tailLength;
        if (@fseek($stream, $tailOffset, SEEK_SET) !== 0) {
            @fclose($stream);
            return null;
        }
        $tail = @fread($stream, $tailLength);
        if (!is_string($tail)) {
            @fclose($stream);
            return null;
        }
        $markerPos = strrpos($tail, GEOIP_MMDB_METADATA_MARKER);
        if ($markerPos === false) {
            @fclose($stream);
            return null;
        }
        $metadataStart = $tailOffset + $markerPos + strlen(GEOIP_MMDB_METADATA_MARKER);
        try {
            [$metadata] = self::decodeFromStream($stream, $size, $metadataStart, $metadataStart, 0);
        } catch (Throwable $error) {
            @fclose($stream);
            return null;
        }
        if (!is_array($metadata)) {
            @fclose($stream);
            return null;
        }
        $major = (int)($metadata['binary_format_major_version'] ?? 0);
        $nodeCount = (int)($metadata['node_count'] ?? 0);
        $recordSize = (int)($metadata['record_size'] ?? 0);
        $ipVersion = (int)($metadata['ip_version'] ?? 0);
        if ($major !== 2 || $nodeCount <= 0 || !in_array($recordSize, [24, 28, 32], true) || !in_array($ipVersion, [4, 6], true)) {
            @fclose($stream);
            return null;
        }
        $nodeByteSize = intdiv($recordSize * 2, 8);
        $searchTreeSize = $nodeCount * $nodeByteSize;
        if ($searchTreeSize + GEOIP_MMDB_DATA_SEPARATOR_BYTES > $metadataStart) {
            @fclose($stream);
            return null;
        }
        return new self($stream, $size, $nodeCount, $recordSize, $ipVersion);
    }

    public function lookupCountry(string $ip): ?string {
        $packed = @inet_pton($ip);
        if (!is_string($packed)) {
            return null;
        }
        $len = strlen($packed);
        // Unwrap IPv4-mapped IPv6 (::ffff:a.b.c.d) before range filtering so dual-stack
        // sockets do not reject public IPv4 peers as reserved IPv6 addresses.
        if ($len === 16 && substr($packed, 0, 12) === "\x00\x00\x00\x00\x00\x00\x00\x00\x00\x00\xff\xff") {
            $packed = substr($packed, 12, 4);
            $len = 4;
            $ip = @inet_ntop($packed);
            if (!is_string($ip)) {
                return null;
            }
        }
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE)) {
            return null;
        }
        if ($this->ipVersion === 4 && $len === 16) {
            return null;
        }
        try {
            $node = ($this->ipVersion === 6 && $len === 4) ? $this->ipv4Start() : 0;
            $bitCount = $len * 8;
            for ($i = 0; $i < $bitCount && $node < $this->nodeCount; ++$i) {
                $byte = ord($packed[$i >> 3]);
                $bit = ($byte >> (7 - ($i & 7))) & 1;
                $node = $this->readNode($node, $bit);
            }
            if ($node <= $this->nodeCount) {
                return null;
            }
            $dataOffset = $this->searchTreeSize + ($node - $this->nodeCount);
            [$record] = self::decodeFromStream($this->stream, $this->fileSize, $dataOffset, $this->dataSectionStart, 0);
        } catch (Throwable $error) {
            return null;
        }
        if (!is_array($record)) {
            return null;
        }
        $code = $record['country']['iso_code']
            ?? $record['registered_country']['iso_code']
            ?? null;
        if (!is_string($code)) {
            return null;
        }
        $code = strtoupper($code);
        return preg_match('/^[A-Z]{2}$/D', $code) ? $code : null;
    }

    private function ipv4Start(): int {
        if ($this->ipv4StartNode !== null) {
            return $this->ipv4StartNode;
        }
        $node = 0;
        for ($i = 0; $i < 96 && $node < $this->nodeCount; ++$i) {
            $node = $this->readNode($node, 0);
        }
        $this->ipv4StartNode = $node;
        return $node;
    }

    private function readNode(int $nodeNumber, int $index): int {
        $offset = $nodeNumber * $this->nodeByteSize;
        $bytes = self::readBytes($this->stream, $this->fileSize, $offset, $this->nodeByteSize);
        if ($this->recordSize === 24) {
            $base = $index === 0 ? 0 : 3;
            return (ord($bytes[$base]) << 16) | (ord($bytes[$base + 1]) << 8) | ord($bytes[$base + 2]);
        }
        if ($this->recordSize === 28) {
            $mid = ord($bytes[3]);
            if ($index === 0) {
                return (($mid >> 4) << 24) | (ord($bytes[0]) << 16) | (ord($bytes[1]) << 8) | ord($bytes[2]);
            }
            return (($mid & 0x0f) << 24) | (ord($bytes[4]) << 16) | (ord($bytes[5]) << 8) | ord($bytes[6]);
        }
        $base = $index === 0 ? 0 : 4;
        return (ord($bytes[$base]) << 24) | (ord($bytes[$base + 1]) << 16) | (ord($bytes[$base + 2]) << 8) | ord($bytes[$base + 3]);
    }

    private static function readBytes($stream, int $fileSize, int $offset, int $length): string {
        if ($length === 0) {
            return '';
        }
        if ($offset < 0 || $length < 0 || $offset + $length > $fileSize) {
            throw new RuntimeException('MMDB read out of bounds');
        }
        if (@fseek($stream, $offset, SEEK_SET) !== 0) {
            throw new RuntimeException('MMDB seek failed');
        }
        $data = @fread($stream, $length);
        if (!is_string($data) || strlen($data) !== $length) {
            throw new RuntimeException('MMDB short read');
        }
        return $data;
    }

    private static function decodeUint(string $bytes): int {
        $value = 0;
        $length = strlen($bytes);
        for ($i = 0; $i < $length; ++$i) {
            $value = ($value << 8) | ord($bytes[$i]);
        }
        return $value;
    }

    /** @return array{0:mixed, 1:int} */
    private static function decodeFromStream($stream, int $fileSize, int $offset, int $baseOffset, int $depth): array {
        if ($depth > 16) {
            throw new RuntimeException('MMDB nesting too deep');
        }
        $ctrl = ord(self::readBytes($stream, $fileSize, $offset, 1));
        ++$offset;
        $type = $ctrl >> 5;

        // Pointer (type 1)
        if ($type === 1) {
            $size = ($ctrl >> 3) & 0x03;
            $low = $ctrl & 0x07;
            if ($size === 0) {
                $packed = ord(self::readBytes($stream, $fileSize, $offset, 1));
                ++$offset;
                $pointer = ($low << 8) | $packed;
            } elseif ($size === 1) {
                $packed = self::decodeUint(self::readBytes($stream, $fileSize, $offset, 2));
                $offset += 2;
                $pointer = (($low << 16) | $packed) + 2048;
            } elseif ($size === 2) {
                $packed = self::decodeUint(self::readBytes($stream, $fileSize, $offset, 3));
                $offset += 3;
                $pointer = (($low << 24) | $packed) + 526336;
            } else {
                $pointer = self::decodeUint(self::readBytes($stream, $fileSize, $offset, 4));
                $offset += 4;
            }
            [$value] = self::decodeFromStream($stream, $fileSize, $baseOffset + $pointer, $baseOffset, $depth + 1);
            return [$value, $offset];
        }

        if ($type === 0) {
            $ext = ord(self::readBytes($stream, $fileSize, $offset, 1));
            ++$offset;
            $type = $ext + 7;
        }

        // Boolean (type 14) carries its value in the size bits with zero payload bytes.
        if ($type === 14) {
            return [($ctrl & 0x1f) !== 0, $offset];
        }

        $size = $ctrl & 0x1f;
        if ($size === 29) {
            $size = 29 + ord(self::readBytes($stream, $fileSize, $offset, 1));
            ++$offset;
        } elseif ($size === 30) {
            $size = 285 + self::decodeUint(self::readBytes($stream, $fileSize, $offset, 2));
            $offset += 2;
        } elseif ($size === 31) {
            $size = 65821 + self::decodeUint(self::readBytes($stream, $fileSize, $offset, 3));
            $offset += 3;
        }

        switch ($type) {
            case 2: // UTF-8 string
                return [self::readBytes($stream, $fileSize, $offset, $size), $offset + $size];
            case 3: // double
                $raw = self::readBytes($stream, $fileSize, $offset, 8);
                return [unpack('E', $raw)[1], $offset + 8];
            case 4: // bytes
                return [self::readBytes($stream, $fileSize, $offset, $size), $offset + $size];
            case 5: // uint16
            case 6: // uint32
                return [self::decodeUint(self::readBytes($stream, $fileSize, $offset, $size)), $offset + $size];
            case 7: // map
                $map = [];
                for ($i = 0; $i < $size; ++$i) {
                    [$key, $offset] = self::decodeFromStream($stream, $fileSize, $offset, $baseOffset, $depth + 1);
                    [$val, $offset] = self::decodeFromStream($stream, $fileSize, $offset, $baseOffset, $depth + 1);
                    if (is_string($key)) {
                        $map[$key] = $val;
                    }
                }
                return [$map, $offset];
            case 8: // int32
                $raw = self::readBytes($stream, $fileSize, $offset, $size);
                $val = self::decodeUint($raw);
                if ($size === 4 && ($val & 0x80000000) !== 0) {
                    $val -= 0x100000000;
                }
                return [$val, $offset + $size];
            case 9: // uint64
                return [self::decodeUint(self::readBytes($stream, $fileSize, $offset, $size)), $offset + $size];
            case 10: // uint128
                return [bin2hex(self::readBytes($stream, $fileSize, $offset, $size)), $offset + $size];
            case 11: // array
                $array = [];
                for ($i = 0; $i < $size; ++$i) {
                    [$item, $offset] = self::decodeFromStream($stream, $fileSize, $offset, $baseOffset, $depth + 1);
                    $array[] = $item;
                }
                return [$array, $offset];
            case 15: // float
                $raw = self::readBytes($stream, $fileSize, $offset, 4);
                return [unpack('G', $raw)[1], $offset + 4];
            default:
                return [null, $offset + $size];
        }
    }
}

/**
 * Look up the ISO 3166-1 alpha-2 country code for an IP address from a local MMDB file.
 * Returns null if the database is absent/unusable or the IP has no public country mapping.
 */
function geoipCountryCode(?string $ip, string $dbPath): ?string {
    if ($ip === null || $ip === '') {
        return null;
    }
    $reader = GeoIpCountryReader::open($dbPath);
    return $reader === null ? null : $reader->lookupCountry($ip);
}
