# Portfolio

A small photo-first portfolio: a home page, a page for each project, and a private page at `/admin` for editing it all.

## Run it on your computer

You need Node 22 or newer.

```bash
npm install
```

```bash
npm run dev
```

- Site: http://localhost:3000
- Editor: http://localhost:3000/admin (no password needed locally)

Local edits are saved to `content/site.json` and `public/uploads`.

## Put it on Vercel

1. Push this folder to a GitHub repo and import it at https://vercel.com/new.
2. In the project, open **Storage**, create a **Blob** store, and set its access to **Public**. You can't change this later.
3. In **Settings > Environment Variables**, add `ADMIN_PASSWORD`. Use a long one (12+ characters), since anyone can reach the sign-in page.
4. Redeploy so the new settings apply.
5. Add your domain under **Settings > Domains**.

Then go to `yourdomain.com/admin`, sign in, edit, and press Save. The site updates without a redeploy.

## Good to know

- The first save on Vercel copies everything into Blob. After that the live site reads from Blob, so later changes to `content/site.json` won't show up there.
- The last 20 saves are kept in the Blob store under `content/`. To go back one, delete the newest file there and redeploy.
- Everything you save is public, including older versions and photos you removed.
- A project's address comes from its title, so renaming a project changes its link.
- Everything in there now is sample text and sample drawings. Replace it before you share the site.
- Colors and the page width are at the top of `app/globals.css`.
