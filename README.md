# proof-of-work

![CI](https://github.com/raafae-sj/proof-of-work/actions/workflows/ci.yml/badge.svg)

I'm Raafae, founder of Raafae Industries Group, based in Greater Manchester. I run a Proxmox homelab, build automation with n8n, and run several small businesses. This repo is a working example of how I write and ship code, alongside an index of the other things I've built.

## The project: `pow-check`

A small command-line service health checker, written in plain Node.js with **no dependencies**. I wrote it because I run my own infrastructure and wanted one command that tells me whether things are up, and whether a certificate is about to expire.

It supports three kinds of check:

| Type | What it verifies |
|------|------------------|
| `http` | The URL responds with a 2xx status, or an exact `expectStatus` you set |
| `tcp`  | A port accepts connections |
| `tls`  | The certificate chain is valid and has at least `warnDays` left |

```bash
git clone https://github.com/raafae-sj/proof-of-work.git
cd proof-of-work
node bin/cli.js --config config.example.json          # human-readable table
node bin/cli.js --config config.example.json --json   # machine-readable output
npm test                                              # run the test suite
```

Example output:

```
  NAME         TYPE  TIME     DETAIL
✓ example-web  http  112ms    HTTP 200
✓ example-tls  tls   98ms     cert valid, 61d left
✓ example-dns  tcp   14ms     connected

All 3 checks passed
```

The exit code is `0` when everything passes, `1` when any check fails, and `2` for bad usage or config. That makes it easy to call from cron, CI, or an n8n Execute Command node.

### Design decisions

- **No dependencies.** It uses only Node's built-in `http`, `https`, `net` and `tls` modules, so there is nothing to install or keep patched.
- **Checks run concurrently, and one failure never stops the others.** Each check is wrapped so an unexpected error becomes a failed result.
- **Every network call has a timeout.** A hanging server can't hang the whole run, and the tests cover this case.
- **Config is validated up front.** All problems are reported together, not one at a time, and a check missing its `url`, `host` or `port` is rejected before any network call — a missing host never falls back to localhost. Bad config exits with code 2.
- **Tests use real local servers** instead of mocks, so they exercise the actual network code paths. They run on Node 18, 20 and 22 in GitHub Actions.

### Layout

```
bin/cli.js        argument parsing, exit codes
src/checks.js     the http / tcp / tls checks
src/run.js        config validation and concurrent execution
src/format.js     table output
test/             node:test suite
.github/workflows CI
```

## Where this comes from

Everything below is public on my GitHub (`raafae-sj`).

| Area | Evidence |
|------|----------|
| Infrastructure and networking | [homelab-infrastructure](https://github.com/raafae-sj/homelab-infrastructure): a Dell OptiPlex running Proxmox, with a managed switch, Let's Encrypt certificates via Cloudflare DNS-01, and documented fixes |
| Automation and AI | [rfx-homelab](https://github.com/raafae-sj/rfx-homelab): a personal assistant built on n8n and Proxmox, using a read-only API token, controlled through Telegram |
| Troubleshooting write-ups | [proxmox-web-interface-troubleshooting](https://github.com/raafae-sj/proxmox-web-interface-troubleshooting) and [How-to-Bypass-Windows-11-Check](https://github.com/raafae-sj/How-to-Bypass-Windows-11-Check) |
| Web | [personal-website](https://github.com/raafae-sj/personal-website): the source for raafaeindustries.com |
| Networking and exposure | [tailscale](https://github.com/raafae-sj/tailscale): Tailscale ACLs, exit node, Serve vs Funnel, CI policy checks |
| PC building | [pc-flipping-guide](https://github.com/raafae-sj/pc-flipping-guide): a guide to buying, building, testing and selling PCs, with a no-dependency Node.js CLI (`flip`) |

## Contact

raafae@raafaeindustries.com · [LinkedIn](https://linkedin.com/in/raafae-sj)

## Licence

MIT. See [LICENSE](LICENSE).
