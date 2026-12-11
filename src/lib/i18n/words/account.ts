import { defineWords } from "@/lib/i18n";

/** My account: everyone's own page (name, role, change password). */
export const accountWords = defineWords({
  en: {
    title: "My account",
    description: "Your sign-in details. Only you can change your password here.",
    name: "Name",
    email: "Email",
    role: "Role",
    changePassword: "Change password",
    currentPassword: "Current password",
    newPassword: "New password",
    confirmNewPassword: "Confirm new password",
    save: "Change password",
    saving: "Saving…",
    savedPasswordsTitle: "Sign in faster on your phone",
    savedPasswordsBody:
      "When your phone offers to save your password, tap Save. Next time it fills it in for you with Face ID, Touch ID or your fingerprint. The password stays locked in your phone's own password keeper, not in this app.",
    signOutTimes:
      "For security, the app signs you out after 2 hours without use, and always after 12 hours.",
  },
  es: {
    title: "Mi cuenta",
    description: "Tus datos para iniciar sesión. Solo tú puedes cambiar tu contraseña aquí.",
    name: "Nombre",
    email: "Correo",
    role: "Rol",
    changePassword: "Cambiar contraseña",
    currentPassword: "Contraseña actual",
    newPassword: "Contraseña nueva",
    confirmNewPassword: "Confirma la contraseña nueva",
    save: "Cambiar contraseña",
    saving: "Guardando…",
    savedPasswordsTitle: "Entra más rápido desde tu teléfono",
    savedPasswordsBody:
      "Cuando tu teléfono ofrezca guardar tu contraseña, toca Guardar. La próxima vez la llenará por ti con Face ID, Touch ID o tu huella. La contraseña queda guardada en el llavero de contraseñas de tu teléfono, no en esta aplicación.",
    signOutTimes:
      "Por seguridad, la aplicación cierra tu sesión después de 2 horas sin usarla, y siempre después de 12 horas.",
  },
});
