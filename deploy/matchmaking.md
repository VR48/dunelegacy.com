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
`current`. The pinned Node 22.23.2 x64 archive SHA-256 is
`d60acfe00a2932254bb0ad20e01b0d74397a0875595de719654b214f4b03f307`.
Install that verified runtime under `/opt/dunecity-matchmaking/node`.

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
restart it. Use **Matchmaking operations**, dispatched manually from `main` with
the exact reviewed, merged website `source_sha` and `operation=update-service`.
It archives only the service and its documented installer files, verifies the
archive hash on the host, refuses to interrupt connected peers, and invokes
`install-matchmaking.sh`. It verifies the running process's release and `ws`
version through its `/proc/<pid>/cwd`, plus loopback health. Failed installation
restores the previous service pointer and restarts only this unit.

The separate `operation=install-admin-key` is a one-time, idempotent append of
`deploy/dunelegacy-metaserver-admin.pub` to root's existing `authorized_keys`.
Both operations use the existing deployment secret and pinned SSH host key;
neither runs on a push or pull request. The operator workflow never synchronizes
the webroot or modifies the game/browser release.

The administrator identity is `dunelegacy_metaserver_admin`, fingerprint
`SHA256:btWXNBeIaCxhtYSYNKsPIQg4Tz5ONpHBFsjU5qgRlc8`. Its private key is the
`private_key` field of Secure Note `SSH claw dunelegacy_metaserver_admin` in
1Password vault `Agent-Operator`. It is loaded through the existing
`~/.config/op/ssh-keys` / `~/.ssh/agent-operator.sock` agent, never a private file.
Use the local public identity to select it:

```sh
ssh -o IdentityAgent="$HOME/.ssh/agent-operator.sock" -o IdentitiesOnly=yes \
  -i "$HOME/.ssh/dunelegacy_metaserver_admin.pub" root@192.81.217.88
```

To revoke, remove only the line containing this public key's base64 key from
`/root/.ssh/authorized_keys`, remove its title from the agent's key list, unload
that public identity with `ssh-add -d`, and archive its vaulted Secure Note.
Preserve every other authorized key. Retire the one-time workflow operation
and its committed public key in a reviewed PR when revoking, so it cannot
reinstall the revoked identity.

After an update, verify root and `/matchmaking` WSS handshakes, signaling health
and a read-only production lobby list. Keep `/play/build.json` and its advertised
runtime hashes unchanged. A production browser check must use its own private
invite lobby, quit both clients, and never join a stranger's matchmaking queue.
For a source undo, revert through a new reviewed PR and redeploy with this same
operation. Emergency recovery uses the retained previous service pointer and
controlled unit restart described above; do not restore databases or web assets.
