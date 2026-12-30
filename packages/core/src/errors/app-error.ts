export type AppErrorCode =
  | "server_unreachable"
  | "outdated_app"
  | "session_expired"
  | "solarman_unavailable"
  | "quota_exhausted"
  | "invalid_request"
  | "invalid_credentials"
  | "too_many_attempts"
  | "login_blocked"
  | "server_error";

/** The only error that leaves the repositories. It never carries the request, which may have the password. */
export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    readonly status: number | null = null,
  ) {
    super(code);
    this.name = "AppError";
  }
}

const texts: Record<AppErrorCode, string> = {
  server_unreachable: "Não consegui falar com o servidor.",
  outdated_app: "Esta versão do Zênite não combina com a do servidor. Atualize o app.",
  session_expired: "Sua sessão terminou. Entre de novo.",
  solarman_unavailable: "A Solarman não respondeu e ainda não há dados salvos.",
  quota_exhausted: "O limite diário de chamadas à Solarman acabou. Tente mais tarde.",
  invalid_request: "Confira o que você digitou.",
  invalid_credentials: "E-mail ou senha incorretos.",
  too_many_attempts: "Muitas tentativas. Espere um minuto.",
  login_blocked: "Muitas senhas erradas. Tente de novo em uma hora.",
  server_error: "Algo deu errado no servidor. Tente de novo.",
};

export function errorText(error: AppError): string {
  return texts[error.code];
}

export function toAppError(reason: unknown): AppError {
  return reason instanceof AppError ? reason : new AppError("server_error");
}
