# Working as a team

AssetForge can serve its own interface to a browser, so several people work on one project that lives on one
PC. Everything runs on that PC; the others only need a browser.

## Turn it on

**Settings → Web and sharing**:

1. **Server on.** By default it listens only on this computer. Choose **local network** to let others on the
   same network connect.
2. Create the **Owner account** (name and a password of at least 8 characters). The owner can do everything,
   including Settings.
3. **Create invite** with a role, how long it is valid (1 hour to 1 week) and how many people can use it.
   Send the copied link. People open it, choose a name and password, and join.

| Role | Can |
|---|---|
| Owner | Everything, including Settings, keys, game builds and terminal access for agent steps |
| Editor | Generate and edit: assets, pipelines, briefs, animation, world, game data, sales packs, store art, trailers |
| Viewer | View only |

**People** shows who is connected. You can change a role or remove an account (their open connection closes)
and revoke invite links.

Edits are merged: when two people change different assets, pipelines or nodes at the same time, both changes
are kept. If they change the same field, the last save wins.

## Server only

**No window at startup (server only)**, or starting AssetForge with `--headless`, runs just the server with
a tray icon. Closing the window while the server is on also keeps AssetForge running in the tray.

## Access from outside your network

On a local network the connection is plain HTTP. To reach the app from elsewhere, or on a network you do not
trust, use a tunnel such as **Tailscale** (recommended) or **Cloudflare Tunnel** instead of opening a port.
API keys stay on the host PC and are never sent to browsers.
