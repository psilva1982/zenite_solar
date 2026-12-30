import { AppError, errorText, type AppErrorCode } from "./app-error";

test.each<[AppErrorCode, string]>([
  ["server_unreachable", "Não consegui falar com o servidor."],
  ["outdated_app", "Esta versão do Zênite não combina com a do servidor. Atualize o app."],
  ["solarman_unavailable", "A Solarman não respondeu e ainda não há dados salvos."],
  ["quota_exhausted", "O limite diário de chamadas à Solarman acabou. Tente mais tarde."],
  ["invalid_credentials", "E-mail ou senha incorretos."],
  ["too_many_attempts", "Muitas tentativas. Espere um minuto."],
  ["login_blocked", "Muitas senhas erradas. Tente de novo em uma hora."],
  ["session_expired", "Sua sessão terminou. Entre de novo."],
  ["server_error", "Algo deu errado no servidor. Tente de novo."],
])("%s", (code, text) => {
  expect(errorText(new AppError(code))).toBe(text);
});
