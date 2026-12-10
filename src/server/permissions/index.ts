import "server-only";

/**
 * Pintu masuk lapisan izin. Pemilik: Zaki.
 *
 * Controller mengimpor dari `@/server/permissions`, bukan dari berkas di dalamnya:
 *   import { requireClassAdmin } from "@/server/permissions";
 */
export {
  readClassAccess,
  requireClassAdmin,
  requireClassMember,
  requireClassProgressViewer,
  requireSubclassAdmin,
  requireSubclassManager,
  requireSubclassMember,
  requireSubclassParticipant,
  type ClassAccess,
  type PermissionOptions,
} from "./class";
export { forPage, requirePageLogin } from "./page";
export { requireSuperadmin } from "./superadmin";
