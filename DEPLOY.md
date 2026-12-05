# Deploying PennyWise (MongoDB edition)

The app now stores everything in MongoDB, so the web server holds no data and can run on any
host, including free tiers with ephemeral disks.

## 1. Free database: MongoDB Atlas (M0)
1. Create an account at https://www.mongodb.com/atlas and create a free **M0** cluster.
2. Database Access -> add a user with a password.
3. Network Access -> allow `0.0.0.0/0` (hosts like Render use changing IPs).
4. Connect -> Drivers -> copy the connection string. This is your `MONGODB_URI`.
   (Put your password in it, and URL-encode special characters.)

## 2. Push to GitHub, then deploy

### Render (free web service)
New -> Blueprint (uses render.yaml) or New -> Web Service -> Docker.
Environment variables: MONGODB_URI, ADMIN_BOOTSTRAP_SECRET (long random), APP_URL
(https://<your-service>.onrender.com), optional GEMINI_API_KEY.
Free services sleep after ~15 idle minutes; data is safe in Atlas.

### Fly.io
fly launch --no-deploy --copy-config
fly secrets set MONGODB_URI=... ADMIN_BOOTSTRAP_SECRET=... APP_URL=https://<app>.fly.dev
fly deploy

### Railway
Deploy from GitHub; add the same variables; no volume needed.

## 3. Check
https://<your-app>/api/health  ->  {"status":"ok"}
Register, then claim Super Admin from Profile & Security using ADMIN_BOOTSTRAP_SECRET.

## Local development
Run MongoDB locally (or use Atlas), copy .env.example to .env, then `npm install && npm run dev`.
