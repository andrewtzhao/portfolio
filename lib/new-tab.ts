/** Every link opens a new tab, so your site stays open. An email opens the mail app instead. */
export const newTab = (url: string) => (/^mailto:/i.test(url) ? {} : { target: "_blank", rel: "noopener" });
