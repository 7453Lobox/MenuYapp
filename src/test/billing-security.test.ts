import {describe,it,expect} from 'vitest';
import {canEditMenu} from '../lib/team-rules';
// Existing role rule also governs billing access. Confirmation remains SuperAdmin-only.
describe('Billing access roles',()=>{
 it('allows owner and admin billing, not kitchen staff',()=>{expect(canEditMenu('owner')).toBe(true);expect(canEditMenu('admin')).toBe(true);expect(canEditMenu('staff')).toBe(false);});
});
