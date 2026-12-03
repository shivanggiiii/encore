# Setup guide

Follow these steps to run the project on your own computer. They are written for Windows; Mac and Linux are the same except for opening the terminal.

## 1. Install Node.js (one time)

1. Go to https://nodejs.org and download the **LTS** version (20, 22 or 24). Run the installer with the default options.
2. Close and reopen your terminal, then check:
   ```
   node -v
   npm -v
   ```
   Both should print a version number.

## 2. Get a MongoDB (one time)

The app stores its data in MongoDB. Pick **one** of these:

**Option A: MongoDB Atlas (free, in the cloud, nothing to install)** - also what you will use when you deploy.
1. Create a free account at https://www.mongodb.com/atlas and create a free **M0** cluster.
2. *Database Access*: add a database user (username and password). Remember the password.
3. *Network Access*: add your IP address (or "Allow access from anywhere", `0.0.0.0/0`, for a college project).
4. *Connect*, then *Drivers*, and copy the connection string. It looks like `mongodb+srv://<user>:<password>@cluster0.xxxxx.mongodb.net/`. Put your user and password in it and add the database name before the `?`, for example `.../encore?retryWrites=true&w=majority`. If the password has special characters like `@`, write them URL-encoded (`@` becomes `%40`).

**Option B: MongoDB on your own computer**
1. Install **MongoDB Community Server** from https://www.mongodb.com/try/download/community (default options; on Windows let it install as a service). Optional: **MongoDB Compass** to look at your data.
2. Your connection string is `mongodb://127.0.0.1:27017/encore`.

## 3. Open the project

1. Unzip the project folder.
2. Put the folder somewhere outside OneDrive (for example `C:\projects`), because OneDrive can break the install.
3. Open the folder in **VS Code** (File, Open Folder) and open a terminal (Terminal, New Terminal). Or open **Command Prompt** and use `cd` to go into the folder that contains `package.json`.

## 4. Install everything (one time)

In PowerShell, if you see "running scripts is disabled", type `npm.cmd` instead of `npm` (for example `npm.cmd run install-all`), or use Command Prompt.

```
npm run install-all
```

This takes a minute or two. It installs the root, server and client packages.

## 5. Fill in the settings (one time)

Copy `server/.env.example` to `server/.env` (same folder, new name) and open it in VS Code. Fill in at least:
- `MONGODB_URI`: the connection string from step 2.
- `JWT_SECRET`: a long random text. Generate one by running `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` and pasting the result.
- `ADMIN_PASSWORD`: choose your own admin password (the admin account is created the first time the server starts).

## 6. Start the app

```
npm run dev
```

Wait until you see both "Server running on http://localhost:5000" (and, the first time, "Default admin created") and the Vite message with `http://localhost:5173`. Then open **http://localhost:5173** in your browser.

To stop the app, press `Ctrl + C` in the terminal.

## 7. Log in as admin

Email and password from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env` (by default `admin@encore.app`). Regular users can register from the Sign in page.

## Optional: add demo data

The app starts with no tickets. To add sample users and listings, stop the app (`Ctrl + C`) and run:

```
npm run seed
```

Then start the app again. Demo logins (password `Demo@123`): `aarav@demo.com`, `diya@demo.com`, `kabir@demo.com`. In PowerShell use `npm.cmd run seed` if `npm` is blocked.

## Optional: run it as a single production server

```
npm run build
npm start
```

Open **http://localhost:5000**. Use this for a demo on one port.

## Optional: run the automated tests

```
npm test
```

You should see 51 passing tests. They need a MongoDB at `mongodb://127.0.0.1:27017` (for Atlas, set `TEST_MONGODB_URI` to your connection string without a database name). They create their own temporary database (`trs_test_...`) and delete it afterwards, so your real data is not touched.

## Settings (`server/.env`)

| Setting | Meaning |
|---------|---------|
| `PORT` | Server port (default 5000) |
| `NODE_ENV` | `development` or `production` |
| `MONGODB_URI` | **Required.** MongoDB connection string (local or Atlas) |
| `MONGODB_DB` | Optional database name that overrides the one in the connection string |
| `JWT_SECRET` | **Required.** Secret used to sign login tokens. Use a long random text |
| `JWT_EXPIRES_IN` | How long a login lasts (default 1d) |
| `APP_TIMEZONE` | Timezone used for "today" (default `Asia/Kolkata`) |
| `SERVICE_CHARGE_PERCENT` | Service charge added to every purchase (default 2) |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | The admin account created the first time the server runs |
| `CORS_ORIGIN` | Optional. Only if the website is hosted at a different address than the server (see DEPLOY.md) |

**`MONGODB_URI` and `JWT_SECRET` are required**: the server will not start until they are set. If `server/.env` does not exist, copy `server/.env.example` to `server/.env`. The admin settings only matter on the first run (the admin is created once); after that, change the admin in the database or start fresh.

## Start fresh (delete all data)

Stop the app and delete the database: in MongoDB Compass (or the Atlas website, *Browse Collections*) drop the `encore` database, or simply set a new `MONGODB_DB` name in `server/.env`. Start the app again: the collections and the admin account are created again automatically.

## Troubleshooting

| Problem | What to do |
|---------|------------|
| "Could not connect to MongoDB" when starting | Check `MONGODB_URI`. Local: is MongoDB running (on Windows, the "MongoDB" service)? Atlas: is your IP address in *Network Access*, are the username and password right, and are special characters in the password URL-encoded (`@` is `%40`)? |
| "MONGODB_URI is missing" or "JWT_SECRET is missing or too weak" | `server/.env` does not exist or those lines are empty. Copy `server/.env.example` to `server/.env` and fill them in |
| `npm test` says tests fail right at the start | No MongoDB is reachable at `mongodb://127.0.0.1:27017`. Start MongoDB, or set `TEST_MONGODB_URI` |
| Errors like `EPERM` or `rmdir` during install, or the install is very slow | The project is inside a OneDrive folder. OneDrive locks the many files npm creates. Move the folder out of OneDrive, for example to `C:\projects\ticket-resale-system-final`, delete any `node_modules` folders, and install again |
| PowerShell says "running scripts is disabled" | Use Command Prompt instead, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` in PowerShell once |
| "Cannot reach the server" in the browser | The server is not running. Start it with `npm run dev` and look for errors in the terminal |
| Port 5000 or 5173 is already in use | Close the other program, or change `PORT` in `server/.env` and the `proxy` and `port` in `client/vite.config.js` |
| Blank page after `npm start` | Run `npm run build` first |
| Forgot a user's password | There is no reset feature. Register a new account, or start fresh (above) |
| Logged out suddenly | Login tokens last one day (`JWT_EXPIRES_IN`), or an admin deactivated the account |
