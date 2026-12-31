// Clash Verge Rev / Mihomo：保留订阅节点，重建策略组、路由和 DNS。
// 分组思路：https://github.com/Adsryen/clash-override
// 规则数据：https://github.com/MetaCubeX/meta-rules-dat
function main(config, profileName) {
  const direct = ["hf-mirror.net", "hf-mirror.com", "tokenfree.dev"];
  const providers = Object.keys(config["proxy-providers"] || {});
  const notice = /剩余流量|剩餘流量|套餐到期|到期时间|距离下次|流量重置|下次重置|订阅地址|官网地址|电报频道|更新时间|更新日期|traffic left|expire date/i;
  const nodes = (config.proxies || []).filter(p =>
    !notice.test(p.name) && !/^(direct|reject|pass|dns)$/i.test(p.type)
  ).map(p => p.name);
  if (!nodes.length && !providers.length) {
    throw new Error("订阅中没有可用代理节点或代理集合，请检查订阅。");
  }

  // 地区组只包含实际匹配的静态节点，不给空地区添加 DIRECT 占位。
  const regions = [
    ["香港", /香港|港岛|香江|香港島|\ud83c\udded\ud83c\uddf0|hong[ -]?kong|(?:^|[^a-z])hk(?![a-z])/i],
    ["台湾", /台湾|台灣|臺灣|台北|高雄|\ud83c\uddf9\ud83c\uddfc|taiwan|taipei|(?:^|[^a-z])tw(?![a-z])/i],
    ["日本", /日本|东京|東京|大阪|\ud83c\uddef\ud83c\uddf5|japan|tokyo|osaka|(?:^|[^a-z])jp(?![a-z])/i],
    ["新加坡", /新加坡|狮城|獅城|\ud83c\uddf8\ud83c\uddec|singapore|(?:^|[^a-z])sg(?![a-z])/i],
    ["美国", /美国|美國|洛杉矶|西雅图|硅谷|\ud83c\uddfa\ud83c\uddf8|united states|(?:^|[^a-z])usa?(?![a-z])/i],
    ["韩国", /韩国|韓國|首尔|首爾|\ud83c\uddf0\ud83c\uddf7|korea|seoul|(?:^|[^a-z])kr(?![a-z])/i],
    ["英国", /英国|英國|伦敦|\ud83c\uddec\ud83c\udde7|london|britain|(?:^|[^a-z])(?:uk|gb)(?![a-z])/i],
    ["德国", /德国|德國|法兰克福|\ud83c\udde9\ud83c\uddea|germany|frankfurt|(?:^|[^a-z])de(?![a-z])/i]
  ];
  const groups = [];
  const taken = new Set((config.proxies || []).map(p => p.name));
  function add(label, proxies, options) {
    let name = label;
    while (taken.has(name)) name += "组";
    taken.add(name);
    groups.push(Object.assign({ name, type: "select", proxies }, options));
    return name;
  }

  // 全订阅只建一个主动测速组；地区和服务组均为手动选择，不重复探测。
  const source = providers.length ? { use: providers, "exclude-filter": notice.source } : {};
  const automatic = add("自动测速", nodes, Object.assign({
    type: "url-test", url: "https://www.gstatic.com/generate_204",
    interval: 600, tolerance: 50, lazy: true, timeout: 5000
  }, source));
  const manual = add("手动选择", nodes, source);
  const choices = [automatic, manual];
  for (const [region, pattern] of regions) {
    const members = nodes.filter(name => pattern.test(name));
    if (members.length) choices.push(add(region + "节点", members));
  }
  const mainGroup = add("节点选择", choices.concat("DIRECT"));
  groups.unshift(groups.pop());
  const routes = [mainGroup].concat(choices, "DIRECT");
  const ai = add("海外 AI", routes);
  const github = add("GitHub", routes);
  const google = add("Google", routes);
  const youtube = add("YouTube", routes);
  const telegram = add("Telegram", routes);
  const streaming = add("海外影音", routes);
  const microsoft = add("微软服务", routes);
  const apple = add("苹果服务", routes);
  const other = add("漏网之鱼", routes);

  config.mode = "rule";
  config["proxy-groups"] = groups;
  delete config["rule-providers"];
  delete config["sub-rules"];
  // Steam 下载与控制面直连：域名清单由 blackmatrix7 规则集维护，脚本内不写死。
  // geosite:steam@cn 只覆盖国内合作 CDN，steamcontent.com 等会先命中 geolocation-!cn 而走代理。
  config["rule-providers"] = {
    "steam-cn": {
      type: "http",
      behavior: "classical",
      format: "yaml",
      url: "https://cdn.jsdelivr.net/gh/blackmatrix7/ios_rule_script@master/rule/Clash/SteamCN/SteamCN.yaml",
      path: "./ruleset/blackmatrix7/SteamCN.yaml",
      interval: 86400
    }
  };
  // 路由和 DNS 复用同一份直连域名分类，避免直连服务依赖虚拟地址映射。
  const localDomains = [
    "GEOSITE,private", "DOMAIN-SUFFIX,cn", "GEOSITE,cn", "GEOSITE,apple-cn",
    "GEOSITE,microsoft@cn", "GEOSITE,category-games@cn", "GEOSITE,steam@cn"
  ];
  config.rules = direct.map(d => "DOMAIN-SUFFIX," + d + ",DIRECT").concat(
    ["RULE-SET,steam-cn,DIRECT"],
    localDomains.map(rule => rule + ",DIRECT"), [
    "GEOIP,private,DIRECT,no-resolve",
    "GEOSITE,category-ai-!cn," + ai,
    "GEOSITE,github," + github,
    "GEOSITE,youtube," + youtube,
    "GEOSITE,google," + google,
    "GEOSITE,telegram," + telegram,
    "GEOSITE,netflix," + streaming,
    "GEOSITE,disney," + streaming,
    "GEOSITE,spotify," + streaming,
    "GEOSITE,microsoft," + microsoft,
    "GEOSITE,apple," + apple,
    "GEOSITE,geolocation-!cn," + mainGroup,
    // 已知境外域名无需先解析；仅剩余流量使用目标 IP 判断国内归属。
    "GEOIP,CN,DIRECT",
    "MATCH," + other
  ]);

  config["tcp-concurrent"] = true;
  config["unified-delay"] = true;
  config["geodata-mode"] = false;
  const base = "https://cdn.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@release/";
  config["geox-url"] = { geosite: base + "geosite.dat", mmdb: base + "country.mmdb" };

  // 三个强制直连域名保留域名映射，避免共享境外 CDN 地址被当作普通 IP 分流。
  const fakeFilter = direct.map(d => "DOMAIN-SUFFIX," + d + ",fake-ip").concat(
    localDomains.map(rule => rule + ",real-ip"), [
      "DOMAIN-SUFFIX,lan,real-ip", "DOMAIN-SUFFIX,local,real-ip",
      "DOMAIN-SUFFIX,home.arpa,real-ip", "DOMAIN-SUFFIX,ntp.org,real-ip",
      "DOMAIN-REGEX,^[^.]+$,real-ip", "DOMAIN-REGEX,^time\\.[^.]+\\.com$,real-ip",
      "DOMAIN-REGEX,^stun\\.[^.]+\\.[^.]+$,real-ip", "MATCH,fake-ip"
    ]);
  // 重载配置后仍能识别应用已缓存的虚拟地址。
  config.profile = Object.assign({}, config.profile, { "store-fake-ip": true });
  const cnDNS = ["https://dns.alidns.com/dns-query#DIRECT", "https://doh.pub/dns-query#DIRECT"];
  const policy = { "+.cn": cnDNS, "geosite:cn": cnDNS, "geosite:private": "system" };
  for (const d of direct) policy["+." + d] = cnDNS;
  const oldDNS = config.dns || {};
  config.dns = {
    enable: true,
    ipv6: config.ipv6 === true && oldDNS.ipv6 !== false,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": oldDNS["fake-ip-range"] || "198.18.0.1/16",
    "fake-ip-filter-mode": "rule",
    "fake-ip-filter": fakeFilter,
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    "proxy-server-nameserver": cnDNS,
    "nameserver-policy": policy,
    nameserver: cnDNS
  };
  if (oldDNS.listen) config.dns.listen = oldDNS.listen;
  return config;
}
