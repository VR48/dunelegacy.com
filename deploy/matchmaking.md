# Browser matchmaking service

The browser Find Match flow uses the upstream P2PKit global FIFO matcher at
`257f3c8eb0c0cf373298225e54c8d09d2f896a42`. The exact upstream server is retained
in `matchmaking-service/server.js` with a provenance header. Only a health
endpoint and graceful service lifecycle are added in `service.mjs`. The `ws`
dependency is pinned with npm integrity metadata; install with `npm ci --ignore-scripts`.

This is separate from `/p2p` room admission and the legacy polling relay. It
carries introductions and ICE/SDP, not game commands. No TURN server is added.

## Production installation

Administrator access is required for the initial TLS proxy and systemd unit.
`install-matchmaking.sh BUNDLE SHA256 FULL_COMMIT` performs the checked installation
on the existing Linux x64 host. The bundle is a git archive containing
`matchmaking-service` and the deployment files, supplied with its independent hash.
Deploy reviewed, committed files and locked dependencies into a root-owned
`/opt/dunecity-matchmaking/releases/<commit>` directory, then atomically switch
`current`. The pinned Node 22.24.0 x64 archive SHA-256 is
`d97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2`.
Install that verified runtime under `/opt/dunecity-matchmaking/node`. When the pinned
version changes, the installer replaces it and keeps the old one as `node-previous`;
to go back, swap the two directories and restart the service.

Install `dunecity-matchmaking.service` under `/etc/systemd/system` and enable it.
It runs as a dynamic unprivileged user with a read-only filesystem, a private
temporary directory, memory/task limits, automatic restart, and loopback binding.
The daemon has no deployment keys, application secrets, or database access.

Enable Apache `proxy`, `proxy_http`, `proxy_wstunnel`, and `rewrite`. Install
`dunecity-matchmaking-apache.conf` under `/etc/apache2/snippets` and include it
inside the existing dunelegacy.com TLS virtual host. Back up that virtual host
before editing it. Run `apache2ctl configtest` before a graceful Apache reload.
The `/` route is proxied only for WebSocket Upgrade requests, matching the SDK's
default. Normal website requests keep their existing behavior. `/matchmaking`
is also supported for explicitly configured clients. Preserve Host/Origin.

Health: `curl --fail http://127.0.0.1:8788/health`. Verify root and dedicated-path
WSS handshakes, pairing, forwarding, and departure cleanup before publishing a
client. Restart the service once and verify recovery before first use. Stopping
it loses its in-memory queue; it does not affect the separate existing room service.

The installation stays outside the rsync-managed webroot, so routine website
updates cannot delete it. Future service updates use a reviewed release directory
and a controlled restart, not arbitrary root execution by the restricted deploy user.
Rollback: restore the previous `current` symlink and restart only this unit; restore
the backed-up TLS vhost and reload Apache if removing the new routes is necessary.

Tests: `npm ci --prefix matchmaking-service --ignore-scripts` followed by
`npm test --prefix matchmaking-service`. Public gameplay and Internet NAT
reachability are separate checks; successful health or loopback tests do not prove them.

## Controlled service updates and administrator access

Routine **Deploy to Droplet** deployments test this service but do not install or
restart it. The deployment pipeline and its `DROPLET_SSH_KEY` have restricted-user
access only, not root access. Matchmaking installation and other administrator
work are performed by an agent on the Mini using the vaulted administrator key.
Do not put that private key in GitHub secrets.

Freeze an exact reviewed, merged website SHA. Create a `git archive --format=tar.gz`
of `matchmaking-service`, `deploy/install-matchmaking.sh`,
`deploy/dunecity-matchmaking.service`, and `deploy/dunecity-matchmaking-apache.conf`.
Compute its SHA-256 locally, transfer it through the agent-backed root SSH
connection below, and verify the independent digest on the host before extracting
the installer. Run that exact archived `install-matchmaking.sh BUNDLE SHA256 SHA`.
This is the installer described above, not a replacement webroot deployment.

Before restarting, verify loopback health and zero waiting/paired/connected peers.
Retain the previous resolved `current` target. If installation or health fails,
restore that symlink atomically and restart only `dunecity-matchmaking.service`;
report the failed attempt and recovery. Verify the running PID's `/proc/<pid>/cwd`,
its `REVISION` and installed `node_modules/ws/package.json`, plus loopback health.

The administrator identity is `dunelegacy_metaserver_admin`, fingerprint
`SHA256:btWXNBeIaCxhtYSYNKsPIQg4Tz5ONpHBFsjU5qgRlc8`. Its private key is the
`private_key` field of Secure Note `SSH claw dunelegacy_metaserver_admin` in
1Password vault `Agent-Operator`. It is loaded through the existing
`~/.config/op/ssh-keys` / `~/.ssh/agent-operator.sock` agent, never a private file.
Use `ssh metaserver-admin` on the Mini. Its stanza must precede `Host *`, which
otherwise selects the personal 1Password agent even when `SSH_AUTH_SOCK` is set:

```sshconfig
Host metaserver-admin
    HostName 192.81.217.88
    HostKeyAlias 192.81.217.88
    User root
    IdentityFile ~/.ssh/dunelegacy_metaserver_admin.pub
    IdentitiesOnly yes
    IdentityAgent ~/.ssh/agent-operator.sock
    StrictHostKeyChecking yes
```

Without that alias, select the approved agent and public identity explicitly:

```sh
ssh -o IdentityAgent="$HOME/.ssh/agent-operator.sock" -o IdentitiesOnly=yes \
  -i "$HOME/.ssh/dunelegacy_metaserver_admin.pub" root@192.81.217.88
```

To revoke, remove only the line containing this public key's base64 key from
`/root/.ssh/authorized_keys`, remove its title from the agent's key list and its
`metaserver-admin` SSH stanza, unload that public identity with `ssh-add -d`,
and archive its vaulted Secure Note.
Preserve every other authorized key. Retire its committed public key in a reviewed
PR when revoking; do not reinstall a revoked identity.

After an update, verify root and `/matchmaking` WSS handshakes, signaling health
and a read-only production lobby list. Confirm `/play` still advertises the same
game version, game source and runtime artifact hashes.

A no-announcement browser check loads the real `/play` UI with the supported
`?relay=` override pointing at an existing same-version isolated release preview.
Create a private invitation lobby, join it from a second isolated browser, confirm
the direct connection, then leave both clients without starting a match. This
avoids production Discord announcements and match statistics; it does not test
a default-production private-lobby join. Never enter a stranger's matchmaking queue.

For a source undo, revert through a new reviewed PR and redeploy with the same
installer. Emergency recovery uses the retained previous service pointer and
controlled unit restart described above; do not restore databases or web assets.
