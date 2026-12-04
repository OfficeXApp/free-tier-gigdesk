// "/" -> HOMEPAGE_REDIRECT_URL when set, else the demo homepage (public/index.html).
export default async (_req, context) => {
  const to = Netlify.env.get("HOMEPAGE_REDIRECT_URL");
  return to ? Response.redirect(to, 302) : context.next();
};
export const config = { path: "/" };
