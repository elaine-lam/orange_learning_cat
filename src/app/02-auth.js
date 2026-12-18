  // 02. Authenticated Supabase gateway
  function restoreSession() {
    try { session = JSON.parse(localStorage.getItem(AUTH_KEY)) || null; }
    catch { session = null; }
  }

  function rememberSession(result) {
    const userId = result.user?.id || result.user_id || session?.user_id;
    if (!userId || !result.access_token || !result.refresh_token) {
      throw Error('登入資料不完整');
    }
    session = {
      user_id: userId,
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_at: result.expires_at || Math.floor(Date.now() / 1000) + result.expires_in
    };
    localStorage.setItem(AUTH_KEY, JSON.stringify(session));
  }

  async function request(path, payload, bearerToken) {
    const response = await fetch(API_ORIGIN + path, {
      method: 'POST',
      headers: {
        apikey: PUBLIC_KEY,
        'Content-Type': 'application/json',
        ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {})
      },
      body: JSON.stringify(payload),
      cache: 'no-store'
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const text = response.status === 401 || response.status === 403
        ? '帳戶未獲邀請，或者登入已失效'
        : (body.message || body.error || '連線失敗') + ` (${response.status})`;
      const error = Error(text);
      error.status = response.status;
      throw error;
    }
    return body;
  }

  async function token() {
    if (!session) throw Error('請先登入');
    if (session.expires_at > Date.now() / 1000 + 60) return session.access_token;
    if (!tokenRefresh) {
      const refresh = async () => {
        const latest = JSON.parse(localStorage.getItem(AUTH_KEY) || 'null');
        if (latest?.user_id === session.user_id && latest.expires_at > Date.now() / 1000 + 60) {
          session = latest;
          return latest.access_token;
        }
        if (latest?.user_id === session.user_id) session = latest;
        rememberSession(await request('/auth/v1/token?grant_type=refresh_token', {
          refresh_token: session.refresh_token
        }));
        return session.access_token;
      };
      const task = navigator.locks
        ? navigator.locks.request(AUTH_KEY, refresh)
        : refresh();
      tokenRefresh = task.finally(() => { tokenRefresh = null; });
    }
    return tokenRefresh;
  }

  async function api(action, details = {}) {
    return request('/rest/v1/rpc/nihongo_member_api', {
      p_action: action,
      p_data: details
    }, await token());
  }
