// ビルド保存のアダプタ。
// - Supabase の環境変数が設定されていて、かつログイン済みなら Supabase に保存
// - それ以外はブラウザの localStorage に保存 (アカウント不要でそのまま使える)
//
// Supabase 側のテーブル定義は supabase/schema.sql を参照。
// ログインUIは今後追加予定。現状は「ログイン済みセッションがあれば使う」形です。

const LOCAL_KEY = "deadlock-jp-builds-v1";

function supabaseConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

let supabaseClientPromise = null;
async function getSupabase() {
  if (!supabaseConfigured()) return null;
  if (!supabaseClientPromise) {
    supabaseClientPromise = import("@supabase/supabase-js").then(({ createClient }) =>
      createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      ),
    );
  }
  return supabaseClientPromise;
}

async function supabaseUser() {
  const supabase = await getSupabase();
  if (!supabase) return { supabase: null, user: null };
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data?.user || null };
}

// ---- localStorage 実装 ----
function localList() {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
  } catch {
    return [];
  }
}
function localWrite(builds) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(builds));
}

export const buildStorage = {
  // 戻り値: [{ id, name, heroId, updatedAt, data }]
  async list() {
    const { supabase, user } = await supabaseUser();
    if (supabase && user) {
      const { data, error } = await supabase
        .from("builds")
        .select("id,name,hero_id,updated_at,data")
        .order("updated_at", { ascending: false });
      if (!error && data) {
        return data.map((row) => ({
          id: row.id,
          name: row.name,
          heroId: row.hero_id,
          updatedAt: row.updated_at,
          data: row.data,
        }));
      }
    }
    return localList();
  },

  // build: { id?, name, heroId, data } 戻り値は保存後のビルド
  async save(build) {
    const now = new Date().toISOString();
    const { supabase, user } = await supabaseUser();
    if (supabase && user) {
      const row = {
        user_id: user.id,
        name: build.name,
        hero_id: build.heroId,
        data: build.data,
        updated_at: now,
      };
      if (build.id && !String(build.id).startsWith("local-")) row.id = build.id;
      const { data, error } = await supabase
        .from("builds")
        .upsert(row)
        .select("id,name,hero_id,updated_at,data")
        .single();
      if (!error && data) {
        return {
          id: data.id,
          name: data.name,
          heroId: data.hero_id,
          updatedAt: data.updated_at,
          data: data.data,
        };
      }
      // Supabase 保存に失敗したらローカルへフォールバック
    }
    const builds = localList();
    const saved = {
      id: build.id || `local-${Date.now()}`,
      name: build.name,
      heroId: build.heroId,
      updatedAt: now,
      data: build.data,
    };
    const index = builds.findIndex((b) => b.id === saved.id);
    if (index >= 0) builds[index] = saved;
    else builds.unshift(saved);
    localWrite(builds);
    return saved;
  },

  async remove(id) {
    const { supabase, user } = await supabaseUser();
    if (supabase && user && !String(id).startsWith("local-")) {
      await supabase.from("builds").delete().eq("id", id);
    }
    localWrite(localList().filter((b) => b.id !== id));
  },
};
