export type TimewebSettings = {
  revision: number;
  agent_id: string | null;
  key_configured: boolean;
  active_provider: "openai" | "openrouter" | "timeweb" | null;
};

const accessId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function timewebWrite(
  current: TimewebSettings,
  agent: string,
  replacement: string,
) {
  const agent_id = agent.trim().toLowerCase();
  if (!accessId.test(agent_id) || !/[1-9a-f]/.test(agent_id))
    throw new Error("Скопируйте Access ID агента в формате UUID из Timeweb.");
  const api_key = replacement.trim();
  if (!api_key && !current.key_configured)
    throw new Error("Введите ключ API для Timeweb.");
  if (
    replacement &&
    (!/^[!-~]{1,4096}$/.test(api_key) || /^\*+$/.test(api_key))
  )
    throw new Error("Вставьте ключ API без пробелов и префикса Bearer.");
  return {
    revision: current.revision,
    agent_id,
    ...(api_key ? { api_key } : {}),
  };
}
