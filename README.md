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

The editor looks like the site. Click any text, photo, link or logo to change it, then press **Publish**. **Save draft** (Cmd+S) keeps your edits without changing the live site.

- **+** adds a project, a job, a section, or, on a project page, any kind of block: text, lists, photos, galleries, video, audio, slides and PDFs, 3D models, before and after sliders, equations, code, buttons or another website. Everything else about an item is in its **…** menu. You can also drop files onto the page, or type `/` in the writing.
- **Text:** select it for bold, italic, underline, highlight, color, links and code. Cmd+B, Cmd+I, Cmd+U and Cmd+K work too.
- **Bento:** in Customize > Page, switch the home page to Bento, then drag tiles around and pull a corner to resize them.
- **Cover:** on a project, click the three dots on its cover to show it below the title, above it, or as a banner. Every project's cover gets the same size.
- **Photos:** click the three dots on a photo to crop it, or drag its corner to resize it.
- **Customize** has colors, fonts, sizes and layouts. Click a part of the page to see only its settings, or search for one. Open a project first to give that project its own look. You can upload your own fonts here.
- **Preview** shows the page as visitors see it, on a computer, tablet or phone, in light or dark.
- **The dot by Publish** is green when everything is live and amber when you have changes. Click it for your versions: see before and after on the real page, undo one change, bring back an older version, or delete the old ones.
- **Resume:** `/resume` is made from the same content, in a LaTeX style. The Resume tab picks what goes on it.
- **Code** has ready-made scrolling animations and effects with sliders, and room for your own JavaScript, CSS and HTML. **Copy for AI** copies the page and your script, so an AI can write code that fits. **Add code > Paste from an AI** takes its answer.
- **Check site**, in the menu (three dots), finds broken links, missing files, scripts with typos and leftover sample text. Click a row to go to it.
- **The menu (three dots)** finds anything (Cmd+K), and downloads or opens a copy of the whole site, and can start you from scratch.

On the live site, go to `yourdomain.com/admin`, sign in, edit, and press Publish. The site updates without a redeploy.

## Good to know

- The first time you publish on Vercel, it copies everything into Blob. After that the live site reads from Blob, so later changes to `content/site.json` won't show up there.
- The last 20 published versions are kept in the Blob store under `content/`. The editor can open any of them.
- Everything you publish is public, including older versions, hidden entries and photos you removed. A draft is stored at a long random address in the same public store, so keep secrets out of it.
- A project's address comes from its title, so renaming a project changes its link.
- Everything in there now is sample text and sample drawings. Replace it before you share the site.
- Style settings are listed in `lib/style.ts`, and `app/site.module.css` turns them into the design.
- Only add fonts whose license allows web use. Trial fonts usually do not.
- Uploads can be up to 200 MB each. Put long videos on YouTube or Vimeo and paste the link.
- Custom HTML blocks run in a sandboxed frame. Code from the Code tab runs in the page itself, so only paste code you trust.

## A copy on GitHub Pages

`https://andrewtzhao.github.io` is a copy of the public pages, without the editor. The [andrewtzhao.github.io](https://github.com/andrewtzhao/andrewtzhao.github.io) repo checks the live site about every 15 minutes and republishes when something changed. To update it right away, run **Publish** under that repo's **Actions** tab.
