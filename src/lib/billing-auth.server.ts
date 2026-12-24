import { requireSession, requireSuperadmin, type Actor } from './session.server';
import { canEditMenu } from './team-rules';
import { lockFor } from './site.server';
import { LOCKED_MSG } from './service';

/** Owner or administrator of the restaurant in view; `developer` asks for the SuperAdmin. */
export async function requireBillingActor(developer = false): Promise<Actor> {
  if (developer) return requireSuperadmin();
  const actor = await requireSession();
  if (!canEditMenu(actor.role)) throw new Error('Sin permiso');
  // Suspended (also when the trial ends): the owner can still choose a plan and pay.
  if ((await lockFor(actor.role))?.state === 'closed') throw new Error(LOCKED_MSG);
  return actor;
}
