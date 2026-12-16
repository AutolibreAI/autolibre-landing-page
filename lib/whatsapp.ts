import { siteConfig } from "@/lib/seo/config";

/**
 * Los números salen SIEMPRE de `siteConfig.contact`: ningún componente escribe
 * una URL de wa.me a mano. wa.me solo acepta dígitos (sin `+`, sin espacios y
 * sin guiones), de ahí el `replace`.
 */
function buildUrl(phoneE164: string, text: string): string {
  const digits = phoneE164.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

/**
 * Link al WhatsApp de SOPORTE con un mensaje precargado: ayuda, proveedores,
 * planes y pagos. Para un pedido va `ordersWhatsappUrl`.
 */
export function whatsappUrl(text: string): string {
  return buildUrl(siteConfig.contact.phoneE164, text);
}

/**
 * Link al WhatsApp del BOT de clientes con un mensaje precargado: todo lo que
 * sea hacer o consultar un pedido (AUT-206).
 */
export function ordersWhatsappUrl(text: string): string {
  return buildUrl(siteConfig.contact.ordersPhoneE164, text);
}
