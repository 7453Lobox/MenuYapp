/** Address and words to invite the team. Pure, so tests can check that a password never travels in the message. */
export const panelAddress = (slug: string) => `${typeof window === "undefined" ? "" : window.location.origin}/panel/${slug}`;
export const teamInvite = (d: { restaurant: string; url: string; who?: { name: string; email: string; role: string } }) => d.who
  ? `Hola${d.who.name ? `, ${d.who.name.split(" ")[0]}` : ""}. Ya tienes acceso al panel de ${d.restaurant}.\n\nEntra aquí: ${d.url}\nTu correo: ${d.who.email}\nTu rol: ${d.who.role}\n\nLa contraseña te la damos aparte. Cámbiala al entrar, en «Mi cuenta».`
  : `Equipo de ${d.restaurant}: este es el link para entrar al panel.\n\n${d.url}\n\nCada uno entra con su correo y su contraseña.`;
