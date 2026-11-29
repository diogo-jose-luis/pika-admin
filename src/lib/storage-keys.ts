export const THEME_STORAGE_KEY = "pika-theme";
export const LOCALE_STORAGE_KEY = "pika-locale";
export const SIDEBAR_COLLAPSED_KEY = "pika-sidebar-collapsed";

/** Token da API. Vive no browser até logout explícito. */
export const STORAGE_TOKEN = "token";
/** Utilizador autenticado (JSON). */
export const STORAGE_USER = "user";
/**
 * Marcado antes de sair do login para o painel.
 * Se o browser voltar ao login com esta marca, a sessão não entrou
 * e o formulário tem de aparecer — caso contrário a página fica em branco.
 */
export const AUTH_BOUNCE_KEY = "pika_auth_bounce";
/** Um único reload depois de um chunk antigo deixar de existir. */
export const CHUNK_RELOAD_KEY = "pika_chunk_reload";
