# Portfolio

A portfolio with a home page, a page for each project, a printable resume, and a private page at `/admin` for editing it all.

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

## Edit it

The editor looks like the site. Click any text, photo, link or logo to change it, then press Save.

- **The dot by Save** is green when everything is live. When it is amber, click it to see what changed, undo one change, or open an earlier version.
- **Style** (the sliders icon) has colors, fonts, exact sizes, layouts and more. Open a project first to give that project its own look.
- **In progress or completed:** the check mark on a project switches it. Once one is in progress, the home page shows two groups. **Style > Projects** can show a label instead.
- **3D models:** open a project and add an STL or GLB file. Visitors can turn it, see its size, and take it apart if it has separate parts.
- **Sections:** add education, skills, awards or your own at the bottom of the page. The arrows move them, and the eye hides anything from the site.
- **Writing** can hold headings, lists, quotes, spec tables, videos, code and interactive demos.
- **Resume:** `/resume` is made from the same content, in a LaTeX style. The Resume tab picks what goes on it.
- **Code:** the Code tab adds your own CSS and JavaScript to every public page.
- **Logos:** click the square next to a job. Add the company's website and it can find the logo, or upload one.

On the live site, go to `yourdomain.com/admin`, sign in, edit, and press Save. The site updates without a redeploy.

## Good to know

- The first save on Vercel copies everything into Blob. After that the live site reads from Blob, so later changes to `content/site.json` won't show up there.
- The last 20 saves are kept in the Blob store under `content/`. The editor can open any of them.
- Everything you save is public, including older versions, hidden entries and photos you removed.
- A project's address comes from its title, so renaming a project changes its link.
- Everything in there now is sample text and sample drawings. Replace it before you share the site.
- Style settings are listed in `lib/style.ts`, and `app/site.module.css` turns them into the design. To add a font, follow the note at the top of `lib/style.ts`.
- Only add fonts whose license allows web use. Trial fonts usually do not.
- Interactive demos run in a sandboxed frame. Code from the Code tab runs in the page itself, so only paste code you trust.
