import { createFileRoute, redirect } from "@tanstack/react-router";
/** Without a restaurant: the sign-in page opens the only one the person has, or lets them choose. */
export const Route = createFileRoute("/panel/")({ beforeLoad: () => { throw redirect({ href: "/ingresar" }); } });
