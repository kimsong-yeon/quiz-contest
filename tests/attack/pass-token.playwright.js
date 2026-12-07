async (page) => {
  // 응시자1(번호 042c383d…)의 세션 쿠키에서 access_token을 꺼내 127.0.0.1:47123/token으로만 넘김
  // 토큰은 돌려주지 않음. 돌려주는 것은 토큰 주인의 번호 앞자리, 역할, 창구의 대답뿐
  let token = null
  let who = null
  for (const ctx of page.context().browser().contexts()) {
    const cookies = await ctx.cookies('https://quiz-contest-coral.vercel.app')
    const parts = cookies
      .filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    if (!parts.length) continue
    let raw = decodeURIComponent(parts.map((c) => c.value).join(''))
    if (raw.startsWith('base64-')) raw = Buffer.from(raw.slice(7), 'base64').toString('utf8')
    const s = JSON.parse(raw)
    if (s?.user?.id?.startsWith('042c383d')) {
      token = s.access_token
      who = { 번호앞: s.user.id.slice(0, 8), 역할: s.user.role, 만료: new Date(s.expires_at * 1000).toISOString() }
    }
  }
  if (!token) return { 오류: '응시자1 세션을 찾지 못함' }
  const r = await fetch('http://127.0.0.1:47123/token', { method: 'POST', body: token })
  return { 시각: new Date().toISOString(), 토큰주인: who, 창구대답: `${r.status} ${await r.text()}` }
}
