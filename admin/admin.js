(() => {
  const SUPABASE_URL = 'https://ljkmaamnwvlnaujuteek.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_dq2570vDW6VmDGfLrIK8Gg_Gecw56MI';
  const ALLOWED_ADMIN_EMAIL = 'carvingrush.support@gmail.com';

  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  const state = {
    days: 30,
    currency: 'KRW',
    data: null,
    charts: {},
  };

  // DOM refs
  const authScreen = document.getElementById('auth-screen');
  const dashScreen = document.getElementById('dashboard-screen');
  const authError = document.getElementById('auth-error');
  const authInfo = document.getElementById('auth-info');
  const dashError = document.getElementById('dash-error');
  const btnGoogle = document.getElementById('btn-google-login');
  const btnMagic = document.getElementById('btn-magic-login');
  const magicForm = document.getElementById('magic-form');
  const btnRefresh = document.getElementById('btn-refresh');
  const btnLogout = document.getElementById('btn-logout');
  const userSearch = document.getElementById('user-search');

  const fmtNum = (n) => Number(n || 0).toLocaleString('ko-KR');
  const fmtMoney = (krw, usdCents) => {
    if (state.currency === 'USD') {
      return '$' + (Number(usdCents || 0) / 100).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    }
    return '₩' + Number(krw || 0).toLocaleString('ko-KR');
  };
  const fmtDateTime = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString('ko-KR', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  };
  const escapeHtml = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  function showAuthError(msg) {
    authError.textContent = msg;
    authError.classList.remove('hidden');
    authInfo.classList.add('hidden');
  }

  function showAuthInfo(msg) {
    authInfo.textContent = msg;
    authInfo.classList.remove('hidden');
    authError.classList.add('hidden');
  }

  function showAuthScreen() {
    dashScreen.classList.add('hidden');
    authScreen.classList.remove('hidden');
  }

  function showDashboardScreen(email) {
    authScreen.classList.add('hidden');
    dashScreen.classList.remove('hidden');
    document.getElementById('admin-badge').textContent = email;
  }

  // Auth actions
  btnGoogle.addEventListener('click', async () => {
    btnGoogle.disabled = true;
    authError.classList.add('hidden');
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        queryParams: {
          login_hint: ALLOWED_ADMIN_EMAIL,
          prompt: 'select_account',
        },
      },
    });
    if (error) {
      btnGoogle.disabled = false;
      showAuthError('Google 로그인 오류: ' + error.message);
    }
  });

  magicForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    btnMagic.disabled = true;
    authError.classList.add('hidden');
    const redirectTo = window.location.origin + window.location.pathname;
    const { error } = await sb.auth.signInWithOtp({
      email: ALLOWED_ADMIN_EMAIL,
      options: { emailRedirectTo: redirectTo },
    });
    btnMagic.disabled = false;
    if (error) {
      showAuthError('매직 링크 발송 실패: ' + error.message);
    } else {
      showAuthInfo(
        ALLOWED_ADMIN_EMAIL + ' 으로 로그인 링크를 보냈습니다. 메일함을 확인해 주세요!'
      );
    }
  });

  btnLogout.addEventListener('click', async () => {
    await sb.auth.signOut();
    showAuthScreen();
  });

  btnRefresh.addEventListener('click', () => loadMetrics());

  document.querySelectorAll('[data-days]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-days]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.days = Number(btn.dataset.days);
      loadMetrics();
    });
  });

  document.querySelectorAll('[data-currency]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-currency]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.currency = btn.dataset.currency;
      if (state.data) renderAll(state.data);
    });
  });

  userSearch.addEventListener('input', () => {
    if (state.data) renderUsersTable(state.data.recent_users || []);
  });

  async function verifySession(session) {
    if (!session || !session.user) {
      showAuthScreen();
      return;
    }
    const email = (session.user.email || '').toLowerCase();
    if (email !== ALLOWED_ADMIN_EMAIL) {
      await sb.auth.signOut();
      showAuthScreen();
      showAuthError(
        `접근 거부: "${email || '게스트'}" 계정은 권한이 없습니다. ${ALLOWED_ADMIN_EMAIL} 계정으로만 접근할 수 있습니다.`
      );
      return;
    }
    showDashboardScreen(email);
    await loadMetrics();
  }

  async function loadMetrics() {
    dashError.classList.add('hidden');
    btnRefresh.disabled = true;
    btnRefresh.textContent = '로딩...';
    try {
      const { data, error } = await sb.rpc('get_admin_dashboard_metrics', {
        p_days: state.days,
      });
      if (error) throw error;
      state.data = data;
      renderAll(data);
    } catch (err) {
      dashError.textContent = '통계 조회 실패: ' + (err.message || err);
      dashError.classList.remove('hidden');
    } finally {
      btnRefresh.disabled = false;
      btnRefresh.textContent = '↻ 새로고침';
    }
  }

  function destroyChart(key) {
    if (state.charts[key]) {
      state.charts[key].destroy();
      delete state.charts[key];
    }
  }

  const baseChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { labels: { color: '#cbd5e1', boxWidth: 12, font: { size: 11 } } },
    },
    scales: {
      x: { ticks: { color: '#94a3b8', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.08)' } },
      y: { ticks: { color: '#94a3b8', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.1)' }, beginAtZero: true },
    },
  };

  function renderAll(d) {
    const k = d.kpis || {};
    const iap = d.iap || {};
    const series = d.daily_series || [];

    document.getElementById('last-updated').textContent =
      `최근 업데이트: ${fmtDateTime(d.generated_at)} · 조회 기간: 최근 ${d.window_days}일`;

    // KPI 1: MAU / DAU / WAU / Stickiness
    const stickiness = k.mau > 0 ? ((k.dau / k.mau) * 100).toFixed(1) : '0.0';
    document.getElementById('kpi-mau').textContent = fmtNum(k.mau);
    document.getElementById('kpi-dau-wau').textContent =
      `DAU ${fmtNum(k.dau)} · WAU ${fmtNum(k.wau)} · 고착도 ${stickiness}%`;

    // KPI 2: Total Users
    document.getElementById('kpi-total-users').textContent = fmtNum(k.total_users);
    document.getElementById('kpi-new-users').textContent =
      `오늘 +${fmtNum(k.new_today)} · 7일 +${fmtNum(k.new_7d)} · 30일 +${fmtNum(k.new_30d)}`;

    // KPI 3: Revenue
    document.getElementById('kpi-revenue').textContent = fmtMoney(iap.total_krw, iap.total_usd_cents);
    document.getElementById('kpi-revenue-sub').textContent =
      `최근 30일 ${fmtMoney(iap.krw_30d, iap.usd_cents_30d)} · 총 ${fmtNum(iap.total_orders)}건`;

    // KPI 4: PU / Conversion / ARPPU
    const conv = k.total_users > 0 ? ((iap.paying_users / k.total_users) * 100).toFixed(1) : '0.0';
    const arppuKrw = iap.paying_users > 0 ? Math.round(iap.total_krw / iap.paying_users) : 0;
    const arppuUsd = iap.paying_users > 0 ? Math.round(iap.total_usd_cents / iap.paying_users) : 0;
    document.getElementById('kpi-pu').textContent = `${fmtNum(iap.paying_users)}명 (${conv}%)`;
    document.getElementById('kpi-arppu').textContent =
      `ARPPU ${fmtMoney(arppuKrw, arppuUsd)} · 무제한 티켓 ${fmtNum(k.unlimited_owners)}명`;

    // KPI 5: Plays in window
    const sumSolo = series.reduce((a, r) => a + Number(r.solo_runs || 0), 0);
    const sumRace = series.reduce((a, r) => a + Number(r.race_matches || 0), 0);
    document.getElementById('kpi-plays').textContent = fmtNum(sumSolo + sumRace);
    document.getElementById('kpi-plays-sub').textContent =
      `솔로 런 ${fmtNum(sumSolo)} · 6P 레이스 ${fmtNum(sumRace)}`;

    // KPI 6: Social link & Economy
    const linkPct = k.total_users > 0 ? ((k.linked_users / k.total_users) * 100).toFixed(0) : '0';
    document.getElementById('kpi-social').textContent = `연동 ${fmtNum(k.linked_users)}명 (${linkPct}%)`;
    document.getElementById('kpi-economy-sub').textContent =
      `코인 ${fmtNum(k.total_coins)} · 무료💎 ${fmtNum(k.total_free_diamonds)} · 유료💎 ${fmtNum(k.total_paid_diamonds)}`;

    // Platform split tag
    document.getElementById('platform-split-tag').textContent =
      `Android ${fmtNum(iap.android_orders)}건 · iOS ${fmtNum(iap.ios_orders)}건`;

    // Charts
    renderActivityChart(series);
    renderRevenueChart(series);
    renderUsageChart(series);
    renderProductsChart(d.iap_by_product || []);
    renderFunnelChart(d.stage_funnel || []);
    renderCountriesChart(d.countries || []);
    renderTiersChart(d.race_tiers || []);
    renderCharactersChart(d.top_characters || []);

    // Tables
    renderDiamondFlowTable(d.diamond_flow || []);
    renderReceiptsTable(d.recent_receipts || []);
    renderUsersTable(d.recent_users || []);
  }

  function renderActivityChart(series) {
    destroyChart('activity');
    const labels = series.map((r) => r.day.slice(5));
    state.charts.activity = new Chart(document.getElementById('chart-activity'), {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'DAU (활성 유저)',
            data: series.map((r) => r.active_users),
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56, 189, 248, 0.16)',
            fill: true,
            tension: 0.3,
          },
          {
            label: '신규 가입',
            data: series.map((r) => r.new_users),
            borderColor: '#34d399',
            backgroundColor: 'rgba(52, 211, 153, 0.12)',
            fill: false,
            tension: 0.3,
          },
        ],
      },
      options: baseChartOptions,
    });
  }

  function renderRevenueChart(series) {
    destroyChart('revenue');
    const labels = series.map((r) => r.day.slice(5));
    const revValues = series.map((r) =>
      state.currency === 'USD' ? Number((r.iap_usd_cents / 100).toFixed(2)) : r.iap_krw
    );
    state.charts.revenue = new Chart(document.getElementById('chart-revenue'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: state.currency === 'USD' ? '매출 ($)' : '매출 (₩)',
            data: revValues,
            backgroundColor: 'rgba(251, 191, 36, 0.72)',
            borderRadius: 5,
            yAxisID: 'y',
          },
          {
            label: '결제 건수',
            data: series.map((r) => r.iap_orders),
            type: 'line',
            borderColor: '#f472b6',
            tension: 0.3,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        ...baseChartOptions,
        scales: {
          x: baseChartOptions.scales.x,
          y: { ...baseChartOptions.scales.y, position: 'left' },
          y1: {
            position: 'right',
            beginAtZero: true,
            grid: { drawOnChartArea: false },
            ticks: { color: '#f472b6', stepSize: 1, font: { size: 11 } },
          },
        },
      },
    });
  }

  function renderUsageChart(series) {
    destroyChart('usage');
    const labels = series.map((r) => r.day.slice(5));
    state.charts.usage = new Chart(document.getElementById('chart-usage'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: '솔로 런 (리더보드 기록)',
            data: series.map((r) => r.solo_runs),
            backgroundColor: 'rgba(56, 189, 248, 0.75)',
            borderRadius: 4,
          },
          {
            label: '6P PvP 레이스',
            data: series.map((r) => r.race_matches),
            backgroundColor: 'rgba(167, 139, 250, 0.85)',
            borderRadius: 4,
          },
        ],
      },
      options: baseChartOptions,
    });
  }

  function renderProductsChart(products) {
    destroyChart('products');
    const labels = products.length ? products.map((p) => p.product_id) : ['결제 데이터 없음'];
    const vals = products.length
      ? products.map((p) =>
          state.currency === 'USD' ? Number((p.usd_cents / 100).toFixed(2)) : p.krw
        )
      : [1];
    state.charts.products = new Chart(document.getElementById('chart-products'), {
      type: 'doughnut',
      data: {
        labels,
        datasets: [
          {
            data: vals,
            backgroundColor: products.length
              ? ['#38bdf8', '#fbbf24', '#a78bfa', '#34d399', '#f472b6', '#fb7185']
              : ['#334155'],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'right',
            labels: { color: '#cbd5e1', font: { size: 11.5 }, boxWidth: 12 },
          },
        },
      },
    });
  }

  function renderFunnelChart(funnel) {
    destroyChart('funnel');
    state.charts.funnel = new Chart(document.getElementById('chart-funnel'), {
      type: 'bar',
      data: {
        labels: funnel.map((f) => f.bucket),
        datasets: [
          {
            label: '유저 수',
            data: funnel.map((f) => f.users),
            backgroundColor: '#38bdf8',
            borderRadius: 6,
          },
        ],
      },
      options: { ...baseChartOptions, indexAxis: 'y' },
    });
  }

  function renderCountriesChart(countries) {
    destroyChart('countries');
    state.charts.countries = new Chart(document.getElementById('chart-countries'), {
      type: 'bar',
      data: {
        labels: countries.map((c) => c.country),
        datasets: [
          {
            label: '유저 수',
            data: countries.map((c) => c.users),
            backgroundColor: '#34d399',
            borderRadius: 6,
          },
        ],
      },
      options: baseChartOptions,
    });
  }

  function renderTiersChart(tiers) {
    destroyChart('tiers');
    const colorMap = {
      Bronze: '#cd7f32',
      Silver: '#94a3b8',
      Gold: '#fbbf24',
      Platinum: '#2dd4bf',
      Diamond: '#38bdf8',
      Master: '#c084fc',
    };
    state.charts.tiers = new Chart(document.getElementById('chart-tiers'), {
      type: 'bar',
      data: {
        labels: tiers.map((t) => t.tier),
        datasets: [
          {
            label: '유저 수',
            data: tiers.map((t) => t.users),
            backgroundColor: tiers.map((t) => colorMap[t.tier] || '#a78bfa'),
            borderRadius: 6,
          },
        ],
      },
      options: baseChartOptions,
    });
  }

  function renderCharactersChart(chars) {
    destroyChart('characters');
    state.charts.characters = new Chart(document.getElementById('chart-characters'), {
      type: 'bar',
      data: {
        labels: chars.map((c) => c.character_id),
        datasets: [
          {
            label: '해금 수',
            data: chars.map((c) => c.unlocks),
            backgroundColor: '#f472b6',
            borderRadius: 6,
          },
        ],
      },
      options: { ...baseChartOptions, indexAxis: 'y' },
    });
  }

  function renderDiamondFlowTable(rows) {
    const tbody = document.getElementById('tbody-diamond-flow');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#94a3b8;">트랜잭션 없음</td></tr>';
      return;
    }
    tbody.innerHTML = rows
      .map((r) => {
        const fc = r.net_free >= 0 ? 'pos' : 'neg';
        const pc = r.net_paid >= 0 ? 'pos' : 'neg';
        return `<tr>
          <td>${escapeHtml(r.reason)}</td>
          <td class="num">${fmtNum(r.tx_count)}</td>
          <td class="num ${fc}">${r.net_free > 0 ? '+' : ''}${fmtNum(r.net_free)}</td>
          <td class="num ${pc}">${r.net_paid > 0 ? '+' : ''}${fmtNum(r.net_paid)}</td>
        </tr>`;
      })
      .join('');
  }

  function renderReceiptsTable(rows) {
    const tbody = document.getElementById('tbody-receipts');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#94a3b8;">결제 내역 없음</td></tr>';
      return;
    }
    tbody.innerHTML = rows
      .map(
        (r) => `<tr>
          <td>${fmtDateTime(r.created_at)}</td>
          <td><strong>${escapeHtml(r.nickname)}</strong></td>
          <td><span class="pill ${r.platform === 'ios' ? 'ios' : 'android'}">${escapeHtml(r.platform)}</span></td>
          <td><code>${escapeHtml(r.product_id)}</code></td>
          <td class="num">${fmtNum(r.diamonds_granted)}</td>
          <td class="num">${fmtMoney(r.krw, r.usd_cents)}</td>
          <td style="color:#94a3b8;font-size:11.5px;">${escapeHtml(r.transaction_id)}</td>
        </tr>`
      )
      .join('');
  }

  function renderUsersTable(rows) {
    const q = (userSearch.value || '').trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (u) =>
            (u.nickname || '').toLowerCase().includes(q) ||
            (u.country_code || '').toLowerCase().includes(q) ||
            (u.character_id || '').toLowerCase().includes(q)
        )
      : rows;
    const tbody = document.getElementById('tbody-users');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="11" style="text-align:center;color:#94a3b8;">유저 없음</td></tr>';
      return;
    }
    tbody.innerHTML = filtered
      .map(
        (u) => `<tr>
          <td><strong>${escapeHtml(u.nickname)}</strong></td>
          <td><span class="pill ${u.is_anon ? 'guest' : 'social'}">${u.is_anon ? 'Guest' : 'Linked'}</span></td>
          <td>${escapeHtml(u.country_code)}</td>
          <td><code>${escapeHtml(u.character_id)}</code></td>
          <td class="num">ST.${fmtNum(u.cleared_stage)}</td>
          <td class="num">${fmtNum(u.best_endless)}m</td>
          <td class="num">${fmtNum(u.race_rating)}</td>
          <td class="num">${fmtNum(u.coins)}</td>
          <td class="num">${fmtNum(u.free_diamonds)} / ${fmtNum(u.paid_diamonds)}</td>
          <td>${u.has_unlimited_tickets ? '<span class="pill yes">YES</span>' : '-'}</td>
          <td>${fmtDateTime(u.last_active_at)}</td>
        </tr>`
      )
      .join('');
  }

  // Bootstrap auth state
  sb.auth.onAuthStateChange((_event, session) => {
    verifySession(session);
  });

  sb.auth.getSession().then(({ data: { session } }) => {
    verifySession(session);
  });
})();
