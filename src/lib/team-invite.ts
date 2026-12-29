/** Address and words to invite the team. Pure, so tests can check that a password never travels in the message. */
export const panelAddress = (slug: string) => `${typeof window === "undefined" ? "" : window.location.origin}/panel/${slug}`;
export const teamInvite = (d: { restaurant: string; url: string; who?: { name: string; email: string; role: string; /** The address already had an account. */ waiting?: boolean } }) => d.who
  ? `Hola${d.who.name ? `, ${d.who.name.split(" ")[0]}` : ""}. Ya tienes acceso al panel de ${d.restaurant}.\n\nEntra aquí: ${d.url}\nTu correo: ${d.who.email}\nTu rol: ${d.who.role}\n\n${d.who.waiting ? "Ese correo ya tenía una cuenta: entra con tu contraseña de siempre. La primera vez te pedirá una clave, que te damos aparte. Tienes 7 días." : "La contraseña te la damos aparte. Cámbiala al entrar, en «Mi cuenta»."}`
  : `Equipo de ${d.restaurant}: este es el link para entrar al panel.\n\n${d.url}\n\nCada uno entra con su correo y su contraseña.`;
