const BASE = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:8080";

async function req(method, path, body) {
  const opts = { method, headers: {} };
  if (body instanceof FormData) {
    opts.body = body;
  } else if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, opts);
  if (!res.ok) {
    const text = await res.text();
    let detail;
    try { detail = JSON.parse(text).detail; } catch { /* kein JSON */ }
    throw new Error(typeof detail === "string" ? detail : text);
  }
  return res.json();
}

export const api = {
  // Students
  importStudents: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return req("POST", "/students/import", fd);
  },
  getStudents:   (params = {}) => req("GET", "/students?" + new URLSearchParams(params)),
  getKlassen:    ()             => req("GET", "/students/klassen"),
  getJahrgaenge: ()             => req("GET", "/students/jahrgaenge"),

  // Disciplines
  getDisciplines:   ()                       => req("GET",  "/disciplines"),
  setEnabled:       (id, enabled)            => req("PUT",  `/disciplines/${id}/enabled?enabled=${enabled}`),

  // Results
  upsertResult:  (studentId, disciplineId, value_raw) =>
    req("PUT", `/results/${studentId}/${disciplineId}`, { value_raw }),
  deleteResult:  (studentId, disciplineId) =>
    req("DELETE", `/results/${studentId}/${disciplineId}`),
  getResults:    (params = {}) => req("GET", "/results?" + new URLSearchParams(params)),

  // Auswertung
  getGesamt:     (alle = false) => req("GET", `/auswertung/gesamt?alle=${alle}`),
  getKlassenRanking: () => req("GET", "/auswertung/klassen"),
  getDisziplin:  (overall = false) => req("GET", `/auswertung/disziplin?overall=${overall}`),

  // Wettkämpfe
  getWettkaempfe:  ()                  => req("GET",    "/wettkampf"),
  createWettkampf: (body)              => req("POST",   "/wettkampf", body),
  getWettkampf:    (id)                => req("GET",    `/wettkampf/${id}`),
  deleteWettkampf: (id)                => req("DELETE", `/wettkampf/${id}`),
  setWertungen:    (id, wertungen)     => req("PUT",    `/wettkampf/${id}/wertungen`, wertungen),
  addTeams:        (id, teams)         => req("POST",   `/wettkampf/${id}/teams`, teams),
  updateTeams:     (id, teams)         => req("PATCH",  `/wettkampf/${id}/teams`, teams),
  deleteTeam:      (id, teamId)        => req("DELETE", `/wettkampf/${id}/teams/${teamId}`),
  startWettkampf:  (id)                => req("POST",   `/wettkampf/${id}/start`),
  setMatchResult:  (id, matchId, body) => req("PUT",    `/wettkampf/${id}/matches/${matchId}/result`, body),
  addMatch:        (id, body)          => req("POST",   `/wettkampf/${id}/matches`, body),
  deleteMatch:     (id, matchId)       => req("DELETE", `/wettkampf/${id}/matches/${matchId}`),
  autoPair:        (id, gruppe)        => req("POST",   `/wettkampf/${id}/auto-pair`, { gruppe }),
  finishWettkampf: (id, punkte)        => req("POST",   `/wettkampf/${id}/finish`, { punkte }),
};
