# File storage (Cloudflare R2)

STEER stores uploads, generated PDF/Word/Excel files, images and app update files in **Cloudflare R2** in production. Render's free server keeps no files between restarts, so files can't live on its disk. While developing, files go to a local folder instead (`./data/store`).

## Set up R2 (about 10 minutes, free tier)

1. Create a free Cloudflare account at https://dash.cloudflare.com and open **R2 Object Storage**. You may be asked to add a payment method even for the free tier; the free allowance covers a small app.
2. **Create bucket:** name it, for example, `steer-files`. Keep it **private** (no public access).
3. Open **Manage R2 API Tokens** → **Create API token**: permission **Object Read & Write**, limited to the `steer-files` bucket.
4. Copy the **Access Key ID** and **Secret Access Key** (shown once), and your **Account ID** (on the R2 overview page).
5. In Render, set:
   ```
   STEER_STORAGE_BACKEND=r2
   STEER_R2_ACCOUNT_ID=<account id>
   STEER_R2_ACCESS_KEY_ID=<access key id>
   STEER_R2_SECRET_ACCESS_KEY=<secret access key>
   STEER_R2_BUCKET=steer-files
   ```
6. Redeploy. New files now go to R2.

## How it's used

- Files are **never public**. Every download goes through STEER, which checks the file belongs to the person asking.
- The database stores a reference (`store://...`), not a disk path. Old records that still hold a disk path keep working.
- Keys are built from IDs, never from what users type, so nobody can reach another person's files or escape a folder.

## Status

| Uses storage | Status |
|---|---|
| Generated PDF/Word/Excel (`files/`) | ✅ |
| App update files (`admin/`) | ✅ |
| Images placed in documents | ✅ (read through storage) |
| Uploaded documents, scans, voice, generated images (`documents/` and the engines that read it) | ⏳ Antigravity: switch `ingest_document` writes and reads to `steer.storage` |
