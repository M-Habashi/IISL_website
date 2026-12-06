# IISL Website

Static website repository for the Intelligent Infrastructure Systems Laboratory.

Live website: https://engineering.purdue.edu/IISL/

## Top-Level Structure

- `index.html`: main IISL homepage. Keep this file at the repository root.
- `pages/`: legacy IISL content pages such as news, people, facilities, projects, and publications.
- `assets/`: shared legacy-site assets used by the root IISL pages:
  - `assets/css/style.css`
  - `assets/images/`
  - `assets/js/`
  - `assets/SpryAssets/`
  - `assets/videos/`
- `CPS_website/`: standalone CPS/MechWorks site. Keep this folder in place and avoid unrelated edits.
- `MECHS/`: MECH website files.
- `RTHS_Curriculum/`: curriculum content kept at the original IISL path because the live MECH Learning Materials page links to it directly.
- `Publications/`: publication PDFs and related documents.
- `bat/`: Windows helper scripts for server sync and GitHub pull/push workflows.
- `tools/vpn-box/`: installer and scripts for vpn-box, the isolated Purdue VPN used to publish from off campus (see `SETUP_PROCEDURE.md`).
- `unused/`: quarantined files that are not part of the live website.

## Local Preview

From the repository root:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000/index.html`.

For the CPS site, use `http://localhost:8000/CPS_website/index.html`.

## Publishing to the Live Site

The live site is served from the ECN web share `\\tools.ecn.purdue.edu\web\entities\IISL`. `bat/clone_to_server.bat` builds `publications_modern` and mirrors the repository to `Z:\entities\IISL`, so `Z:` must point at that share. The share is only reachable from the Purdue network or the Purdue VPN.

### Off campus without the Cisco client (vpn-box)

Full step-by-step setup for a new machine, with troubleshooting: [`SETUP_PROCEDURE.md`](SETUP_PROCEDURE.md). Install with `powershell -ExecutionPolicy Bypass -File tools\vpn-box\install-vpn-box.ps1`.

`vpn-box` is a small WSL (Alpine Linux) environment, installed by default at `D:\wsl\vpn-box`. It runs OpenConnect, an open-source client for Cisco AnyConnect servers, against `webvpn.purdue.edu`. It exposes the VPN only as local ports, so Windows routing, DNS and Wi-Fi are never changed:

- `127.0.0.1:11080`: SOCKS5 proxy into the Purdue network.
- `127.0.0.1:4450`: forwarded to `tools.ecn.purdue.edu:445` (the web share).

Steps:

1. Run `D:\wsl\vpn-box\vpn-up.cmd`. A Purdue (Microsoft) sign-in page opens. Sign in, approve the number in Microsoft Authenticator, and keep the vpn-box window open. One sign-in lasts several days.
2. Run `bat\map_server_drive_via_vpn.bat`. It maps `Z:` to the share through port 4450 (`net use ... /TCPPORT:4450`, which needs Windows 11 24H2 or later) and asks for the ECN share login. Never commit that login to this repository.
3. Run `bat\clone_to_server.bat` as usual.
4. Run `bat\map_server_drive_via_vpn.bat off` to unmap `Z:`, then `D:\wsl\vpn-box\vpn-down.cmd` to disconnect.

`clone_to_server.bat` uses `robocopy /PURGE`, which deletes server files that are not in the local repository. Before the first publish from a new machine, preview the changes with a dry run:

```powershell
robocopy . Z:\entities\IISL /E /PURGE /L /NJH /XD .git unused node_modules dist publications_modern
```

With the Cisco Secure Client connected (full tunnel), you can instead map `Z:` straight to `\\tools.ecn.purdue.edu\web` and skip vpn-box.

Setup details and troubleshooting are in [`SETUP_PROCEDURE.md`](SETUP_PROCEDURE.md).

## Prof Dyke Manuscript Link Request Instructions

Use the redirect page when a manuscript needs one stable IISL link that can first point to a local PDF and later point to the published location.

Public redirect URL after deployment. This is the stable link to share and reuse later for the published page:

```text
https://engineering.purdue.edu/IISL/redirect/AIAA-LSED-TF-Opion-Paper/
```

Do not share the direct PDF URL. Share only the stable redirect URL above so the same link can later point to the publication page.

Redirect file:

```text
redirect/AIAA-LSED-TF-Opion-Paper/index.html
```

To update the destination, change only the `TARGET_URL` line. The current temporary PDF target is:

```js
const TARGET_URL = "../AIAA%20LSED%20TF%20Opion%20Paper.pdf";
```

The PDF is hosted next to the redirect page:

```text
redirect/AIAA LSED TF Opion Paper.pdf
```

After the manuscript is published, replace that same line with the final public link, for example:

```js
const TARGET_URL = "https://doi.org/10.xxxx/xxxxx";
```
