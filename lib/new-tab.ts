/** Links to other websites and to files open a new tab. Your own pages stay in the same one, and an email opens the mail app. */
export const newTab = (url: string) => (/^https?:|^\/uploads\//i.test(url) ? { target: "_blank", rel: "noopener" } : {});
