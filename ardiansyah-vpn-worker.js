const BRAND = {
  name: "ARDIANSYAH VPN",
  domain: "art99.my.id",
  vpsHost: "id1.art99.my.id",
  vpsIp: "38.191.91.244",
  waNumber: "085266069807",
  qrisName: "GasTopup, Konter",
  qrisNmid: "ID1026653770689",
};

const SERVERS = {
  id: { id: "id", label: "Indonesia (Jakarta)", host: "id1.art99.my.id", ip: "38.191.91.244" },
  sg: { id: "sg", label: "Singapura (SG)", host: "sg1.art99.my.id", ip: "38.191.91.244" },
};

const PROTOCOLS = {
  vless: { id: "vless", label: "VLESS WS (TLS & Non-TLS)" },
  ssh: { id: "ssh", label: "SSH WebSocket (WS & SSL)" },
  slowdns: { id: "slowdns", label: "SlowDNS Tunneling" },
};

const PACKAGES = {
  0: { days: 0, label: "Trial 1 Jam (60 Menit)", shortLabel: "TRIAL 1 JAM", price: 0 },
  1: { days: 1, label: "1 Hari (Maks 1x klaim)", shortLabel: "1 HARI", price: 2000 },
  7: { days: 7, label: "7 Hari (Limit 2 IP)", shortLabel: "7 HARI", price: 3500 },
  15: { days: 15, label: "15 Hari (Limit 2 IP)", shortLabel: "15 HARI", price: 6000 },
  30: { days: 30, label: "30 Hari (Paling Hemat)", shortLabel: "30 HARI", price: 10000 },
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "content-type": "application/json; charset=UTF-8",
      "access-control-allow-origin": "*",
    },
  });
}

function htmlResponse(html, status = 200) {
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=UTF-8" },
  });
}

function formatRupiah(amount) {
  return "Rp " + Number(amount || 0).toLocaleString("id-ID");
}

function randomSecret(len = 10) {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function pickUniqueCode(orders, basePrice) {
  if (!basePrice || Number(basePrice) <= 0) return 0;
  const used = new Set();
  for (const o of orders) {
    if (o && o.status === "MENUNGGU_PEMBAYARAN" && Number(o.basePrice) === Number(basePrice)) {
      used.add(Number(o.uniqueCode));
    }
  }
  for (let i = 0; i < 150; i++) {
    const code = Math.floor(Math.random() * 99) + 1;
    if (!used.has(code)) return code;
  }
  return Math.floor(Math.random() * 99) + 1;
}

function normalizeRemoteAccount(order, remoteData, env) {
  const srv = SERVERS[order.server] || SERVERS.id;
  const addr = (order.bug || "").trim() || srv.host;
  const tag = encodeURIComponent(
    `ARDIANSYAH-${order.server.toUpperCase()}-${order.username}-${order.days === 0 ? "TRIAL" : order.days + "D"}`
  );

  const rawText = typeof remoteData === "string"
    ? remoteData
    : (remoteData && (remoteData.raw_text || remoteData.output || remoteData.message || remoteData.data?.raw)) || "";

  const uuidMatch = rawText.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  const vlessLinkMatch = rawText.match(/vless:\/\/[^\s"'<>]+/i);

  const uuid =
    (remoteData && (remoteData.uuid || remoteData.id || remoteData.data?.uuid)) ||
    (uuidMatch ? uuidMatch[0] : crypto.randomUUID());

  if (order.protocol === "vless") {
    const tls =
      (remoteData && (remoteData.vless_tls || remoteData.tls || remoteData.link || remoteData.data?.vless_tls || remoteData.data?.link)) ||
      (vlessLinkMatch ? vlessLinkMatch[0] : "") ||
      `vless://${uuid}@${addr}:443?encryption=none&security=tls&sni=${encodeURIComponent(BRAND.domain)}&type=ws&host=${encodeURIComponent(BRAND.domain)}&path=%2Fvless#${tag}`;
    const nontls =
      (remoteData && (remoteData.vless_nontls || remoteData.nontls || remoteData.data?.vless_nontls)) ||
      `vless://${uuid}@${addr}:80?encryption=none&security=none&type=ws&host=${encodeURIComponent(BRAND.domain)}&path=%2Fvless#${tag}-NONTLS`;

    return {
      type: "VLESS WS",
      username: order.username,
      uuid,
      domain: srv.host,
      primaryLabel: "VLESS WS TLS (Port 443)",
      secondaryLabel: "VLESS WS Non-TLS (Port 80)",
      primary: tls,
      secondary: nontls,
      summary: tls,
      rawResponse: remoteData || null,
    };
  }

  const password =
    (remoteData && (remoteData.password || remoteData.pass || remoteData.data?.password)) || randomSecret(10);

  if (order.protocol === "slowdns") {
    const nsDomain = String((env && env.SLOWDNS_NS) || `ns.${BRAND.domain}`).trim();
    const pubKey = String((env && env.SLOWDNS_PUBKEY) || "ISI_PUBKEY_SLOWDNS").trim();
    const primary = rawText.trim()
      ? rawText.trim()
      : `Nameserver (NS): ${nsDomain}
PubKey: ${pubKey}
User: ${order.username}
Pass: ${password}
Target Host: ${srv.host}`;
    const secondary = `dns://${order.username}:${password}@${nsDomain}:53?pubkey=${encodeURIComponent(pubKey)}#${tag}`;
    return {
      type: "SlowDNS",
      username: order.username,
      password,
      domain: srv.host,
      primaryLabel: "Detail Akun SlowDNS",
      secondaryLabel: "Format DNS URI",
      primary,
      secondary,
      summary: primary,
      rawResponse: remoteData || null,
    };
  }

  const primary = rawText.trim()
    ? rawText.trim()
    : `Host: ${addr}
SNI/Host: ${BRAND.domain}
Server: ${srv.host}
User: ${order.username}
Pass: ${password}
Port WS: 80 | SSL/TLS: 443
Path: /ssh`;
  const secondary = `ssh://${order.username}:${password}@${addr}:80#${tag}`;
  return {
    type: "SSH WebSocket",
    username: order.username,
    password,
    domain: srv.host,
    primaryLabel: "Detail Akun SSH WebSocket",
    secondaryLabel: "Link / Info Port Tambahan",
    primary,
    secondary,
    summary: primary,
    rawResponse: remoteData || null,
  };
}

async function provisionOnVpsApi(order, env) {
  const srv = SERVERS[order.server] || SERVERS.id;
  const baseUrl = String((env && env.VPS_API_BASE) || `https://${srv.host}`).replace(/\/+$/, "");
  const token = String((env && env.VPS_API_TOKEN) || "").trim();
  const isTrial = Number(order.days) === 0;

  let endpointPath = "";
  let payload = {};

  if (order.protocol === "vless") {
    endpointPath = isTrial ? "/vps/trialvlessall" : "/vps/vlessall";
    payload = isTrial
      ? { username: order.username || "", limitip: 2, minutes: 60 }
      : { username: order.username, expired: Number(order.days), limitip: 2, kuota: 0 };
  } else if (order.protocol === "ssh") {
    const customCreatePath = String((env && env.VPS_SSH_CREATE_PATH) || "").trim();
    const customTrialPath = String((env && env.VPS_SSH_TRIAL_PATH) || "").trim();
    endpointPath = isTrial
      ? (customTrialPath || "/vps/trialssh")
      : (customCreatePath || "/vps/ssh");
    payload = isTrial
      ? { username: order.username || "", limitip: 2, minutes: 60 }
      : { username: order.username, expired: Number(order.days), limitip: 2, kuota: 0 };
  } else if (order.protocol === "slowdns") {
    const customCreatePath = String((env && env.VPS_SLOWDNS_CREATE_PATH) || "").trim();
    const customTrialPath = String((env && env.VPS_SLOWDNS_TRIAL_PATH) || "").trim();
    endpointPath = isTrial
      ? (customTrialPath || "/vps/trialslowdns")
      : (customCreatePath || "/vps/slowdns");
    payload = isTrial
      ? { username: order.username || "", limitip: 2, minutes: 60 }
      : { username: order.username, expired: Number(order.days), limitip: 2, kuota: 0 };
  } else {
    return {
      ok: false,
      skipped: true,
      reason: "Protokol tidak dikenali; memakai format lokal.",
      account: normalizeRemoteAccount(order, null, env),
    };
  }

  if (!token) {
    return {
      ok: false,
      skipped: true,
      reason: "VPS_API_TOKEN belum diisi; memakai generator akun lokal.",
      account: normalizeRemoteAccount(order, null, env),
    };
  }

  try {
    const res = await fetch(`${baseUrl}${endpointPath}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "accept": "application/json, text/plain, */*",
        "authorization": `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const text = await res.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { raw_text: text };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        endpoint: `${baseUrl}${endpointPath}`,
        error: (parsed && (parsed.message || parsed.error)) || text || `HTTP ${res.status}`,
        account: normalizeRemoteAccount(order, null, env),
      };
    }

    return {
      ok: true,
      status: res.status,
      endpoint: `${baseUrl}${endpointPath}`,
      account: normalizeRemoteAccount(order, parsed, env),
    };
  } catch (err) {
    return {
      ok: false,
      endpoint: `${baseUrl}${endpointPath}`,
      error: err.message,
      account: normalizeRemoteAccount(order, null, env),
    };
  }
}

function renderHtml() {
  return `<!DOCTYPE html>
<html lang="id" class="dark scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${BRAND.name} — Order Otomatis 24 Jam</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.5.1/css/all.min.css" />
  <style>
    :root {
      --bg-main: #0f111a;
      --bg-card: #161926;
      --neon-purple: #bb9af7;
      --neon-blue: #7aa2f7;
      --neon-green: #9ece6a;
      --neon-cyan: #7dcfff;
    }
    body {
      background-color: var(--bg-main);
      color: #c0caf5;
      font-family: 'Inter', system-ui, -apple-system, sans-serif;
      background-image:
        radial-gradient(circle at 12% 15%, rgba(187, 154, 247, 0.14), transparent 35%),
        radial-gradient(circle at 88% 85%, rgba(122, 162, 247, 0.14), transparent 35%);
    }
    .font-mono-code { font-family: 'JetBrains Mono', monospace; }
    .gradient-title {
      background: linear-gradient(90deg, #bb9af7, #7aa2f7, #9ece6a, #bb9af7);
      background-size: 300% 300%;
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      animation: flowGrad 6s ease infinite;
    }
    @keyframes flowGrad {
      0% { background-position: 0% 50%; }
      50% { background-position: 100% 50%; }
      100% { background-position: 0% 50%; }
    }
    .card-tokyo {
      background: rgba(22, 25, 38, 0.92);
      backdrop-filter: blur(12px);
      border: 1px solid #292e42;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
    }
    .active-opt {
      border-color: #7aa2f7 !important;
      background: rgba(122, 162, 247, 0.14) !important;
      box-shadow: 0 0 18px rgba(122, 162, 247, 0.2);
    }
  </style>
</head>
<body class="min-h-screen pb-14 flex flex-col antialiased selection:bg-purple-500/30 selection:text-purple-200">
  <div id="toastContainer" class="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"></div>

  <header class="border-b border-[#292e42] bg-[#131622]/90 backdrop-blur sticky top-0 z-30">
    <div class="max-w-5xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
      <div class="flex items-center gap-3">
        <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-[#bb9af7] via-[#7aa2f7] to-[#9ece6a] p-[1.5px] shadow-lg shadow-purple-500/20 shrink-0">
          <div class="w-full h-full bg-[#0f111a] rounded-[10px] flex items-center justify-center">
            <i class="fa-solid fa-bolt text-[#bb9af7] text-base"></i>
          </div>
        </div>
        <div>
          <h1 class="text-lg sm:text-2xl font-extrabold tracking-wide gradient-title leading-tight">${BRAND.name}</h1>
          <p class="text-[11px] sm:text-xs text-[#787c99]">
            Store VLESS • SSH WS • SlowDNS • QRIS Angka Unik • <span class="text-[#9ece6a] font-mono-code">${BRAND.domain}</span>
          </p>
        </div>
      </div>

      <a href="https://wa.me/62${BRAND.waNumber.replace(/^0/, "")}?text=${encodeURIComponent("Halo Admin Ardiansyah VPN, saya butuh bantuan order.")}" target="_blank" rel="noopener"
         class="text-xs px-3 py-2 rounded-xl bg-[#9ece6a]/15 hover:bg-[#9ece6a]/25 border border-[#9ece6a]/40 text-[#9ece6a] font-semibold transition flex items-center gap-1.5">
        <i class="fa-brands fa-whatsapp text-sm"></i>
        <span>WA Admin</span>
      </a>
    </div>
  </header>

  <main class="max-w-5xl mx-auto w-full px-4 pt-6 grid grid-cols-1 lg:grid-cols-3 gap-6 flex-grow">
    <div class="lg:col-span-2 space-y-5">
      <section class="card-tokyo rounded-2xl p-5">
        <h2 class="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#bb9af7] mb-3 flex items-center gap-2">
          <i class="fa-solid fa-server"></i>
          <span>1. Pilih Lokasi Server</span>
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button type="button" id="srv-id" onclick="selectServer('id')" class="active-opt text-left p-4 rounded-xl border border-[#292e42] bg-[#1e2235] transition">
            <div class="flex items-center justify-between">
              <span class="font-bold text-white text-sm">Indonesia (Jakarta)</span>
              <span class="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-[#9ece6a]/20 text-[#9ece6a] font-bold">ONLINE</span>
            </div>
            <p class="text-xs text-[#7dcfff] mt-1 font-mono-code">id1.art99.my.id</p>
            <p class="text-[11px] text-[#787c99] mt-1">SC 1FORCR API • VLESS, SSH &amp; SlowDNS</p>
          </button>

          <button type="button" id="srv-sg" onclick="selectServer('sg')" class="text-left p-4 rounded-xl border border-[#292e42] bg-[#1e2235] transition">
            <div class="flex items-center justify-between">
              <span class="font-bold text-white text-sm">Singapura (SG)</span>
              <span class="text-[10px] font-mono-code px-2 py-0.5 rounded-full bg-[#9ece6a]/20 text-[#9ece6a] font-bold">ONLINE</span>
            </div>
            <p class="text-xs text-[#7dcfff] mt-1 font-mono-code">sg1.art99.my.id</p>
            <p class="text-[11px] text-[#787c99] mt-1">Jalur internasional cepat &amp; stabil</p>
          </button>
        </div>
      </section>

      <section class="card-tokyo rounded-2xl p-5">
        <h2 class="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#bb9af7] mb-3 flex items-center gap-2">
          <i class="fa-solid fa-network-wired"></i>
          <span>2. Pilih Layanan &amp; Durasi</span>
        </h2>

        <div class="grid grid-cols-3 gap-2 mb-4">
          <button type="button" id="proto-vless" onclick="selectProtocol('vless')" class="active-opt p-2.5 rounded-xl border border-[#292e42] bg-[#1e2235] text-xs font-bold text-white transition">VLESS WS</button>
          <button type="button" id="proto-ssh" onclick="selectProtocol('ssh')" class="p-2.5 rounded-xl border border-[#292e42] bg-[#1e2235] text-xs font-bold text-white transition">SSH WS</button>
          <button type="button" id="proto-slowdns" onclick="selectProtocol('slowdns')" class="p-2.5 rounded-xl border border-[#292e42] bg-[#1e2235] text-xs font-bold text-white transition">SlowDNS</button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <button type="button" id="dur-0" onclick="selectDuration(0)" class="p-3 rounded-xl border border-[#292e42] bg-[#1e2235] text-center transition">
            <div class="text-[11px] font-bold text-[#9ece6a]">TRIAL 1 JAM</div>
            <div class="text-sm font-extrabold text-white mt-1">GRATIS</div>
            <div class="text-[10px] text-[#787c99] mt-0.5">Maks 1x / 24 jam</div>
          </button>
          <button type="button" id="dur-1" onclick="selectDuration(1)" class="p-3 rounded-xl border border-[#292e42] bg-[#1e2235] text-center transition">
            <div class="text-[11px] font-bold text-[#7dcfff]">1 HARI</div>
            <div class="text-sm font-extrabold text-white mt-1">Rp 2.000</div>
            <div class="text-[10px] text-[#787c99] mt-0.5">+ Angka Unik</div>
          </button>
          <button type="button" id="dur-7" onclick="selectDuration(7)" class="p-3 rounded-xl border border-[#292e42] bg-[#1e2235] text-center transition">
            <div class="text-[11px] font-bold text-[#a9b1d6]">7 HARI</div>
            <div class="text-sm font-extrabold text-white mt-1">Rp 3.500</div>
            <div class="text-[10px] text-[#787c99] mt-0.5">+ Angka Unik</div>
          </button>
          <button type="button" id="dur-15" onclick="selectDuration(15)" class="p-3 rounded-xl border border-[#292e42] bg-[#1e2235] text-center transition">
            <div class="text-[11px] font-bold text-[#a9b1d6]">15 HARI</div>
            <div class="text-sm font-extrabold text-white mt-1">Rp 6.000</div>
            <div class="text-[10px] text-[#787c99] mt-0.5">+ Angka Unik</div>
          </button>
          <button type="button" id="dur-30" onclick="selectDuration(30)" class="active-opt p-3 rounded-xl border border-[#292e42] bg-[#1e2235] text-center transition">
            <div class="text-[11px] font-bold text-[#bb9af7]">30 HARI</div>
            <div class="text-sm font-extrabold text-white mt-1">Rp 10.000</div>
            <div class="text-[10px] text-[#9ece6a] mt-0.5">+ Angka Unik</div>
          </button>
        </div>
      </section>

      <section class="card-tokyo rounded-2xl p-5 space-y-4">
        <h2 class="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#bb9af7] flex items-center gap-2">
          <i class="fa-solid fa-user-shield"></i>
          <span>3. Username &amp; Bug Host / IP CDN</span>
        </h2>

        <div>
          <label for="usernameInput" class="block text-xs text-[#a9b1d6] mb-1.5">
            Username Akun <span id="userHint" class="text-[#787c99]">(wajib diisi, huruf kecil &amp; angka, tanpa spasi)</span>
          </label>
          <div class="relative">
            <input id="usernameInput" type="text" placeholder="contoh: alfen01" maxlength="16" autocomplete="off"
                   oninput="sanitizeUsername(this)"
                   class="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-[#1e2235] border border-[#3b4261] text-white font-mono-code text-sm focus:outline-none focus:border-[#7aa2f7]" />
            <button type="button" onclick="generateRandomUsername()" title="Acak Username"
                    class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#a9b1d6] hover:text-[#bb9af7] p-1">
              <i class="fa-solid fa-dice"></i>
            </button>
          </div>
        </div>

        <div>
          <label for="bugInput" class="block text-xs text-[#a9b1d6] mb-1.5">Bug Host / IP CDN</label>
          <input id="bugInput" type="text" value="104.17.3.81" oninput="updateSummary()"
                 class="w-full px-3.5 py-2.5 rounded-xl bg-[#1e2235] border border-[#3b4261] text-[#9ece6a] font-mono-code text-sm focus:outline-none focus:border-[#7aa2f7]" />
          <div class="flex flex-wrap items-center gap-1.5 mt-2.5">
            <span class="text-[11px] text-[#787c99] mr-1">Preset:</span>
            <button type="button" onclick="setBug('104.17.3.81')" class="text-[11px] font-mono-code px-2.5 py-1 rounded-lg bg-[#292e42] hover:bg-[#3b4261] text-[#7dcfff] transition">104.17.3.81</button>
            <button type="button" onclick="setBug('104.17.3.82')" class="text-[11px] font-mono-code px-2.5 py-1 rounded-lg bg-[#292e42] hover:bg-[#3b4261] text-[#7dcfff] transition">104.17.3.82</button>
            <button type="button" onclick="setBug('ava.game.naver.com')" class="text-[11px] font-mono-code px-2.5 py-1 rounded-lg bg-[#292e42] hover:bg-[#3b4261] text-[#7dcfff] transition">ava.game.naver.com</button>
            <button type="button" onclick="setBug('')" class="text-[11px] font-mono-code px-2.5 py-1 rounded-lg bg-[#292e42] hover:bg-[#3b4261] text-[#a9b1d6] transition">Direct Domain</button>
          </div>
        </div>
      </section>
    </div>

    <div class="space-y-5">
      <section class="card-tokyo rounded-2xl p-5 lg:sticky lg:top-24">
        <h2 class="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#7aa2f7] mb-4 flex items-center gap-2">
          <i class="fa-solid fa-receipt"></i>
          <span>Ringkasan Pesanan</span>
        </h2>

        <div class="space-y-2.5 text-xs border-b border-[#292e42] pb-4">
          <div class="flex justify-between gap-2">
            <span class="text-[#787c99]">Layanan</span>
            <span id="sumProto" class="font-bold text-white text-right">VLESS WS (TLS &amp; Non-TLS)</span>
          </div>
          <div class="flex justify-between gap-2">
            <span class="text-[#787c99]">Server</span>
            <span id="sumServer" class="font-semibold text-[#7dcfff] text-right">Indonesia (id1.art99.my.id)</span>
          </div>
          <div class="flex justify-between gap-2">
            <span class="text-[#787c99]">Durasi</span>
            <span id="sumDuration" class="font-semibold text-white text-right">30 Hari (Paling Hemat)</span>
          </div>
          <div class="flex justify-between gap-2">
            <span class="text-[#787c99]">Username</span>
            <span id="sumUser" class="font-mono-code text-white text-right">-</span>
          </div>
          <div class="flex justify-between gap-2">
            <span class="text-[#787c99]">Bug / CDN</span>
            <span id="sumBug" class="font-mono-code text-[#9ece6a] text-right">104.17.3.81</span>
          </div>
          <div class="flex justify-between gap-2">
            <span class="text-[#787c99]">QRIS</span>
            <span class="font-semibold text-[#bb9af7] text-right">${BRAND.qrisName}</span>
          </div>
        </div>

        <div class="flex items-center justify-between py-4">
          <span class="text-xs text-[#a9b1d6]">Harga Dasar</span>
          <span id="sumPrice" class="text-xl font-extrabold font-mono-code text-[#9ece6a]">Rp 10.000</span>
        </div>

        <button type="button" id="submitBtn" onclick="submitOrder()"
                class="w-full py-3 px-4 rounded-xl font-bold text-sm bg-gradient-to-r from-[#7aa2f7] to-[#bb9af7] text-[#0f111a] hover:opacity-95 transition shadow-lg shadow-purple-500/20 flex items-center justify-center gap-2">
          <i class="fa-solid fa-qrcode"></i>
          <span id="submitBtnLabel">Buat Tagihan QRIS + Angka Unik</span>
        </button>

        <div class="mt-4 pt-3 border-t border-[#292e42] text-[11px] text-[#787c99] leading-relaxed">
          <i class="fa-solid fa-circle-info text-[#7dcfff] mr-1"></i>
          Paket berbayar otomatis menambah <strong class="text-[#9ece6a]">angka unik (1–99)</strong> agar nominal bayar tepat dan mudah dicocokkan.
        </div>
      </section>
    </div>
  </main>

  <div id="resultModal" class="fixed inset-0 bg-black/80 backdrop-blur-sm hidden items-center justify-center p-4 z-50">
    <div class="card-tokyo rounded-2xl max-w-lg w-full p-5 space-y-4 border border-[#7aa2f7]/40 max-h-[90vh] overflow-y-auto">
      <div class="flex items-center justify-between border-b border-[#292e42] pb-3">
        <h3 id="modalTitle" class="font-bold text-base text-[#9ece6a]">Tagihan QRIS Dibuat</h3>
        <button type="button" onclick="closeModal()" class="text-xs px-3 py-1.5 rounded-lg bg-[#292e42] hover:bg-[#3b4261] text-white transition">Tutup</button>
      </div>

      <div id="pendingBox" class="hidden space-y-3">
        <div class="p-3.5 rounded-xl bg-[#0f111a] border border-[#9ece6a]/50 space-y-1.5">
          <div class="text-xs text-[#a9b1d6]">Bayar Nominal Tepat ke QRIS <strong class="text-white">${BRAND.qrisName}</strong> (${BRAND.qrisNmid}):</div>
          <div id="exactPayAmount" class="text-2xl font-extrabold font-mono-code text-[#9ece6a]"></div>
          <div id="uniqueCodeInfo" class="text-[11px] text-[#7dcfff]"></div>
        </div>
        <button type="button" id="approveBtn" onclick="approveCurrentOrder()"
                class="w-full py-3 px-4 rounded-xl bg-[#9ece6a] text-[#0f111a] font-extrabold text-xs hover:opacity-95 transition">
          Konfirmasi Bayar Pas &amp; Terbitkan Akun Sekarang
        </button>
      </div>

      <div id="accountBox" class="hidden space-y-3">
        <div id="provInfo" class="text-[11px] px-3 py-2 rounded-xl bg-[#0f111a] border border-[#292e42] text-[#7dcfff]"></div>

        <div class="grid grid-cols-2 gap-2 text-xs bg-[#0f111a] p-3.5 rounded-xl border border-[#292e42]">
          <div><span class="text-[#787c99]">Username:</span> <b id="resUser" class="text-white font-mono-code"></b></div>
          <div><span class="text-[#787c99]">Masa Aktif:</span> <b id="resDur" class="text-[#9ece6a]"></b></div>
          <div class="col-span-2"><span class="text-[#787c99]">Server:</span> <b id="resServerDomain" class="text-[#7dcfff] font-mono-code"></b></div>
        </div>

        <div>
          <div class="flex justify-between items-center mb-1">
            <span id="resPrimaryLabel" class="text-[11px] font-bold text-[#bb9af7]">Config Utama</span>
            <button type="button" onclick="copyText('resPrimary')" class="text-[11px] px-2.5 py-1 rounded-lg bg-[#7aa2f7] text-[#0f111a] font-bold hover:opacity-90">Salin</button>
          </div>
          <textarea id="resPrimary" rows="4" readonly class="w-full p-2.5 rounded-xl bg-[#0f111a] border border-[#292e42] text-[11px] font-mono-code text-[#c0caf5] focus:outline-none"></textarea>
        </div>

        <div>
          <div class="flex justify-between items-center mb-1">
            <span id="resSecondaryLabel" class="text-[11px] font-bold text-[#7dcfff]">Config Alternatif</span>
            <button type="button" onclick="copyText('resSecondary')" class="text-[11px] px-2.5 py-1 rounded-lg bg-[#292e42] hover:bg-[#3b4261] text-white font-semibold">Salin</button>
          </div>
          <textarea id="resSecondary" rows="2" readonly class="w-full p-2.5 rounded-xl bg-[#0f111a] border border-[#292e42] text-[11px] font-mono-code text-[#a9b1d6] focus:outline-none"></textarea>
        </div>
      </div>
    </div>
  </div>

  <section class="max-w-5xl mx-auto w-full px-4 mt-8">
    <div class="card-tokyo rounded-2xl p-5">
      <div class="flex items-center justify-between mb-3">
        <h2 class="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#7dcfff] flex items-center gap-2">
          <i class="fa-solid fa-clock-rotate-left"></i>
          <span>Riwayat Akun Tersimpan</span>
        </h2>
        <button type="button" onclick="clearHistory()" class="text-[11px] text-[#f7768e] hover:underline font-medium">Hapus Riwayat</button>
      </div>
      <div id="historyList" class="space-y-2.5 text-xs text-[#787c99]">Belum ada riwayat pesanan di perangkat ini.</div>
    </div>
  </section>

  <script>
    const PRICES = { 0: 0, 1: 2000, 7: 3500, 15: 6000, 30: 10000 };
    const DUR_LABELS = {
      0: "Trial 1 Jam (60 Menit)",
      1: "1 Hari (Maks 1x klaim)",
      7: "7 Hari (Limit 2 IP)",
      15: "15 Hari (Limit 2 IP)",
      30: "30 Hari (Paling Hemat)",
    };
    const PROTO_LABELS = {
      vless: "VLESS WS (TLS & Non-TLS)",
      ssh: "SSH WebSocket (WS & SSL)",
      slowdns: "SlowDNS Tunneling",
    };

    let state = { server: "id", protocol: "vless", expired: 30, activeOrderId: null };

    function showToast(msg, type = "info") {
      const container = document.getElementById("toastContainer");
      const el = document.createElement("div");
      const colors = {
        success: "border-[#9ece6a]/60 text-[#9ece6a]",
        error: "border-[#f7768e]/60 text-[#f7768e]",
        info: "border-[#7aa2f7]/60 text-[#c0caf5]",
      };
      el.className = "pointer-events-auto bg-[#161926]/95 border " + (colors[type] || colors.info) + " px-4 py-3 rounded-xl shadow-xl text-xs font-medium backdrop-blur";
      el.textContent = msg;
      container.appendChild(el);
      setTimeout(() => { el.style.opacity = "0"; setTimeout(() => el.remove(), 300); }, 3000);
    }

    function selectServer(srv) {
      state.server = srv;
      ["id", "sg"].forEach((k) => document.getElementById("srv-" + k).classList.toggle("active-opt", k === srv));
      updateSummary();
    }

    function selectProtocol(proto) {
      state.protocol = proto;
      ["vless", "ssh", "slowdns"].forEach((p) => document.getElementById("proto-" + p).classList.toggle("active-opt", p === proto));
      updateSummary();
    }

    function selectDuration(days) {
      state.expired = days;
      [0, 1, 7, 15, 30].forEach((d) => document.getElementById("dur-" + d).classList.toggle("active-opt", d === days));
      const isTrial = days === 0;
      document.getElementById("userHint").textContent = isTrial
        ? "(opsional untuk trial — kosongkan agar dibuat otomatis)"
        : "(wajib diisi, huruf kecil & angka, tanpa spasi)";
      updateSummary();
    }

    function sanitizeUsername(input) {
      input.value = input.value.toLowerCase().replace(/[^a-z0-9_-]/g, "");
      updateSummary();
    }

    function generateRandomUsername() {
      document.getElementById("usernameInput").value = "ardi" + Math.floor(1000 + Math.random() * 9000);
      updateSummary();
    }

    function setBug(val) {
      document.getElementById("bugInput").value = val;
      updateSummary();
    }

    function updateSummary() {
      const host = state.server === "sg" ? "sg1.art99.my.id" : "id1.art99.my.id";
      const srvName = state.server === "sg" ? "Singapura (" + host + ")" : "Indonesia (" + host + ")";
      const userVal = document.getElementById("usernameInput").value.trim();
      const bugVal = document.getElementById("bugInput").value.trim() || host;
      const isTrial = state.expired === 0;

      document.getElementById("sumProto").textContent = PROTO_LABELS[state.protocol];
      document.getElementById("sumServer").textContent = srvName;
      document.getElementById("sumDuration").textContent = DUR_LABELS[state.expired];
      document.getElementById("sumUser").textContent = userVal || (isTrial ? "(Acak Otomatis)" : "-");
      document.getElementById("sumBug").textContent = bugVal;
      document.getElementById("sumPrice").textContent = isTrial ? "GRATIS" : "Rp " + PRICES[state.expired].toLocaleString("id-ID");
      document.getElementById("submitBtnLabel").textContent = isTrial ? "Klaim Trial 1 Jam Sekarang" : "Buat Tagihan QRIS + Angka Unik";
    }

    async function submitOrder() {
      const isTrial = state.expired === 0;
      const username = document.getElementById("usernameInput").value.trim();
      const bug = document.getElementById("bugInput").value.trim();
      const btn = document.getElementById("submitBtn");

      if (!isTrial && username.length < 3) {
        showToast("Masukkan username minimal 3 karakter.", "error");
        return;
      }

      if (isTrial) {
        const lockKey = "ard_trial_" + state.server + "_" + state.protocol;
        const last = Number(localStorage.getItem(lockKey) || 0);
        if (last && Date.now() - last < 86400 * 1000) {
          showToast("Trial maksimal 1x per 24 jam untuk server & layanan ini.", "error");
          return;
        }
      }

      btn.disabled = true;
      btn.classList.add("opacity-60");

      try {
        const res = await fetch("/api/order", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            server: state.server,
            protocol: state.protocol,
            days: state.expired,
            username,
            bug,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Gagal membuat order");

        const order = data.order;
        state.activeOrderId = order.id;

        if (order.status === "LUNAS_AKTIF" && order.account) {
          if (isTrial) localStorage.setItem("ard_trial_" + state.server + "_" + state.protocol, String(Date.now()));
          showAccount(order);
          saveHistory(order);
          showToast("Akun berhasil diterbitkan!", "success");
        } else {
          showPending(order);
          showToast("Tagihan QRIS dengan angka unik dibuat!", "success");
        }
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        btn.disabled = false;
        btn.classList.remove("opacity-60");
      }
    }

    function showPending(order) {
      const modal = document.getElementById("resultModal");
      document.getElementById("modalTitle").textContent = "Menunggu Pembayaran (" + order.id + ")";
      document.getElementById("pendingBox").classList.remove("hidden");
      document.getElementById("accountBox").classList.add("hidden");
      document.getElementById("exactPayAmount").textContent = order.totalAmountFormatted;
      document.getElementById("uniqueCodeInfo").textContent = "Harga dasar " + order.basePriceFormatted + " + angka unik " + order.uniqueCode;
      modal.classList.remove("hidden");
      modal.classList.add("flex");
    }

    async function approveCurrentOrder() {
      if (!state.activeOrderId) return;
      const btn = document.getElementById("approveBtn");
      btn.disabled = true;
      btn.textContent = "Menerbitkan Akun...";
      try {
        const res = await fetch("/api/order/" + encodeURIComponent(state.activeOrderId) + "/approve", { method: "POST" });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Gagal menerbitkan akun");
        showAccount(data.order);
        saveHistory(data.order);
        showToast("Pembayaran dikonfirmasi & akun aktif!", "success");
      } catch (err) {
        showToast(err.message, "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "Konfirmasi Bayar Pas & Terbitkan Akun Sekarang";
      }
    }

    function showAccount(order) {
      const modal = document.getElementById("resultModal");
      document.getElementById("modalTitle").textContent = "Akun Aktif (" + order.account.type + ")";
      document.getElementById("pendingBox").classList.add("hidden");
      document.getElementById("accountBox").classList.remove("hidden");

      const provEl = document.getElementById("provInfo");
      if (order.provision && order.provision.ok) {
        provEl.textContent = "VPS API: Berhasil dibuat di " + order.provision.endpoint;
      } else if (order.provision && order.provision.error) {
        provEl.textContent = "VPS API (" + (order.provision.endpoint || "") + "): " + order.provision.error + " (fallback format siap pakai)";
      } else {
        provEl.textContent = "Mode lokal / siap pakai untuk 1FTunnel";
      }

      document.getElementById("resUser").textContent = order.username;
      document.getElementById("resDur").textContent = order.durationLabel;
      document.getElementById("resServerDomain").textContent = order.account.domain;
      document.getElementById("resPrimaryLabel").textContent = order.account.primaryLabel;
      document.getElementById("resSecondaryLabel").textContent = order.account.secondaryLabel;
      document.getElementById("resPrimary").value = order.account.primary;
      document.getElementById("resSecondary").value = order.account.secondary;

      modal.classList.remove("hidden");
      modal.classList.add("flex");
    }

    function closeModal() {
      const modal = document.getElementById("resultModal");
      modal.classList.add("hidden");
      modal.classList.remove("flex");
    }

    function copyText(id) {
      const el = document.getElementById(id);
      if (!el || !el.value) return;
      const ta = document.createElement("textarea");
      ta.value = el.value;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showToast("Berhasil disalin!", "success");
      } catch (_) {
        showToast("Gagal menyalin otomatis.", "error");
      }
      document.body.removeChild(ta);
    }

    function saveHistory(order) {
      const list = JSON.parse(localStorage.getItem("ard_vless_history") || "[]");
      list.unshift({
        username: order.username,
        type: order.account.type,
        domain: order.account.domain,
        duration: order.durationLabel,
        primary: order.account.primary,
        time: new Date().toLocaleString("id-ID"),
      });
      localStorage.setItem("ard_vless_history", JSON.stringify(list.slice(0, 15)));
      renderHistory();
    }

    function renderHistory() {
      const list = JSON.parse(localStorage.getItem("ard_vless_history") || "[]");
      const box = document.getElementById("historyList");
      if (!list.length) {
        box.innerHTML = "Belum ada riwayat pesanan di perangkat ini.";
        return;
      }
      box.innerHTML = list.map((item, idx) =>
        '<div class="p-3.5 rounded-xl bg-[#0f111a] border border-[#292e42] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">' +
          '<div class="min-w-0">' +
            '<div class="font-bold text-white font-mono-code truncate">' + item.username + ' <span class="text-[#7dcfff] font-normal">(' + item.type + ' • ' + item.domain + ')</span></div>' +
            '<div class="text-[11px] text-[#787c99] mt-0.5">' + item.duration + ' • ' + item.time + '</div>' +
          '</div>' +
          '<button type="button" onclick="copyHist(' + idx + ')" class="text-[11px] px-3 py-1.5 rounded-lg bg-[#292e42] hover:bg-[#3b4261] text-[#9ece6a] font-semibold shrink-0 transition">Salin Config</button>' +
        '</div>'
      ).join("");
    }

    function copyHist(idx) {
      const list = JSON.parse(localStorage.getItem("ard_vless_history") || "[]");
      if (!list[idx] || !list[idx].primary) return;
      const ta = document.createElement("textarea");
      ta.value = list[idx].primary;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); showToast("Config disalin!", "success"); } catch (_) {}
      document.body.removeChild(ta);
    }

    function clearHistory() {
      localStorage.removeItem("ard_vless_history");
      renderHistory();
      showToast("Riwayat dihapus.", "info");
    }

    document.addEventListener("DOMContentLoaded", () => {
      updateSummary();
      renderHistory();
    });
  </script>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-methods": "GET,POST,OPTIONS",
          "access-control-allow-headers": "content-type",
        },
      });
    }

    if (request.method === "GET" && (path === "/" || path === "/order")) {
      return htmlResponse(renderHtml());
    }

    if (request.method === "GET" && path === "/api/status") {
      return jsonResponse({
        success: true,
        brand: BRAND,
        kvBound: Boolean(env.ORDER_KV),
        vpsTokenConfigured: Boolean(env.VPS_API_TOKEN),
      });
    }

    if (request.method === "POST" && path === "/api/order") {
      if (!env.ORDER_KV) {
        return jsonResponse({ success: false, error: "Binding ORDER_KV belum terpasang" }, 500);
      }

      let body = {};
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ success: false, error: "Format JSON tidak valid" }, 400);
      }

      const server = SERVERS[String(body.server || "id").toLowerCase()] ? String(body.server || "id").toLowerCase() : "id";
      const protocol = PROTOCOLS[String(body.protocol || "vless").toLowerCase()] ? String(body.protocol || "vless").toLowerCase() : "vless";
      const pkg = PACKAGES[Number(body.days)];
      if (!pkg) {
        return jsonResponse({ success: false, error: "Durasi tidak valid" }, 400);
      }

      const isTrial = pkg.days === 0;
      let username = String(body.username || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
      if (!username && isTrial) {
        username = "trial" + Math.floor(1000 + Math.random() * 9000);
      }
      if (!/^[a-z0-9_-]{3,16}$/.test(username)) {
        return jsonResponse({ success: false, error: "Username harus 3-16 karakter (huruf kecil, angka, _ atau -)" }, 400);
      }

      const bug = String(body.bug || "").trim();
      const id = (isTrial ? "TRL-" : "ORD-") + Date.now().toString(36).toUpperCase();

      let uniqueCode = 0;
      let totalAmount = 0;
      if (!isTrial) {
        const list = await env.ORDER_KV.list({ prefix: "order:" });
        const existing = [];
        for (const key of list.keys) {
          const raw = await env.ORDER_KV.get(key.name);
          if (raw) {
            try { existing.push(JSON.parse(raw)); } catch {}
          }
        }
        uniqueCode = pickUniqueCode(existing, pkg.price);
        totalAmount = Number(pkg.price) + uniqueCode;
      }

      const order = {
        id,
        server,
        protocol,
        protocolLabel: PROTOCOLS[protocol].label,
        days: pkg.days,
        durationLabel: pkg.label,
        basePrice: pkg.price,
        basePriceFormatted: formatRupiah(pkg.price),
        uniqueCode,
        totalAmount,
        totalAmountFormatted: formatRupiah(totalAmount),
        username,
        bug,
        status: isTrial ? "LUNAS_AKTIF" : "MENUNGGU_PEMBAYARAN",
        qrisName: BRAND.qrisName,
        qrisNmid: BRAND.qrisNmid,
        createdAt: new Date().toISOString(),
      };

      if (isTrial) {
        order.paidAt = new Date().toISOString();
        const prov = await provisionOnVpsApi(order, env);
        order.account = prov.account;
        order.provision = prov;
      }

      await env.ORDER_KV.put(`order:${id}`, JSON.stringify(order));
      return jsonResponse({ success: true, order });
    }

    const approveMatch = path.match(/^\/api\/order\/([A-Za-z0-9_-]+)\/approve$/);
    if (request.method === "POST" && approveMatch) {
      if (!env.ORDER_KV) {
        return jsonResponse({ success: false, error: "Binding ORDER_KV belum terpasang" }, 500);
      }
      const raw = await env.ORDER_KV.get(`order:${approveMatch[1]}`);
      if (!raw) {
        return jsonResponse({ success: false, error: "Order tidak ditemukan" }, 404);
      }
      const order = JSON.parse(raw);
      order.status = "LUNAS_AKTIF";
      order.paidAt = order.paidAt || new Date().toISOString();
      if (!order.account) {
        const prov = await provisionOnVpsApi(order, env);
        order.account = prov.account;
        order.provision = prov;
      }
      await env.ORDER_KV.put(`order:${order.id}`, JSON.stringify(order));
      return jsonResponse({ success: true, order });
    }

    if (request.method === "GET" && path === "/api/orders") {
      if (!env.ORDER_KV) {
        return jsonResponse({ success: false, error: "Binding ORDER_KV belum terpasang" }, 500);
      }
      const list = await env.ORDER_KV.list({ prefix: "order:" });
      const orders = [];
      for (const key of list.keys) {
        const raw = await env.ORDER_KV.get(key.name);
        if (raw) {
          try { orders.push(JSON.parse(raw)); } catch {}
        }
      }
      orders.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return jsonResponse({ success: true, total: orders.length, orders });
    }

    return jsonResponse({ success: false, error: "Endpoint tidak ditemukan" }, 404);
  },
};
