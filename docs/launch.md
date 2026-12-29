# mantistype deployment

## Run the release

1. Extract **mantistype-web.zip** into its own application directory outside any public document root. Keep the included `dist`, `server`, `src` and package files together. The ZIP contains a compiled frontend and the Node.js API.
2. Install Node.js 24.12 or later and run `npm ci --omit=dev` from that directory.
3. Set `MONGODB_URI` in the Node process environment from your hosting provider’s secrets manager. The Windows launcher can also read `%LOCALAPPDATA%\mantistype\server.env`. That file is separate from the deployment archive. The database user needs read, write and index creation access to the database in the URI (default `mantistype`). Allow the server’s outbound address in Atlas.
4. Run `npm start`. The app binds to loopback, with port 4173 by default. Set `PORT` to change it. Look for “MongoDB ready”. If the database is unavailable, guests can still use the typing app.
5. For a public launch, set `PUBLIC_ORIGIN` to the exact HTTPS origin without a trailing slash and restart the process. Terminate HTTPS at a reverse proxy on the same host, route the whole origin including `/api/` to Node, preserve the Host header and replace incoming forwarding headers with the client address and protocol. Setting the public origin enables Secure cookies. Keep API responses private and uncached. Only `dist` is served as static files. Never expose the application directory through another web server.

## Check the launch

- Complete a test as a guest and open the heatmap. **Stats** should prompt for sign-in. Guest history is opt-in. Confirm that imported guest results stay unranked.
- Register a test account, edit the profile, finish a test and sign in on another browser to verify its history. Sign out and confirm the account dashboard closes. Test private practice with **Save new results** disabled.
- Test the service worker update prompt and a cached guest session offline. Keep the previous release for rollback.

## Data and operations

MongoDB stores users, sessions and results. Passwords use salted scrypt. The server stores hashed random session identifiers and checks the 30-day expiry on each authenticated request. Session expiry also has a MongoDB TTL index. Email addresses are normalized and unique. Authentication attempts are rate limited in MongoDB and sign-in failures are also limited per process.

Name and goal edits sync across devices. Settings and learning progress have separate optional cloud backups in Account. Previous device history can be imported explicitly under **Settings → Data & privacy**. Scores and key timing summaries can include up to four-character sequences from custom passages. For built-in English exercises, adaptive learning also saves word and two-word counts with each result. Code and custom passages are excluded from whole-word tracking. Include these details, the hosting provider, retention, deletion and support contacts in your privacy notice.

Before rollout, configure backups, monitoring and abuse controls at the proxy. Verify the production host for passkeys and secure cookies. Email verification and password reset by email require `SMTP_HOST` and `SMTP_FROM`. Set `SMTP_PORT` (default 465), `SMTP_USER` and `SMTP_PASSWORD` as needed. Account also supports recovery codes and self-service deletion. Configure `MANTIS_ADMIN_ID` only for a trusted moderator.

Use MongoDB 5.2 or later. The server checks live scores against issued prompts and timing before ranking. Private imports, offline retries and shared-device guest transfers are unranked. Visible accounts can appear publicly. Verify profile privacy and shared score links before release.

On Netlify, use the repository build and function routes. Provide the MongoDB and email credentials only to functions. Provide the HTTPS site origin as `PUBLIC_ORIGIN` for the build and runtime or use Netlify’s site URL. Check `/api/session`, `/account/`, a shared profile, and an offline reload after deployment. Keep the generated app files and service worker from the same build.
