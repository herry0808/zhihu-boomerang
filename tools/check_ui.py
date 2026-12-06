"""出样稿前的界面检查：试玩时出过的几类问题，逐个话题走一遍自动查。
用法：python check_ui.py <网址> [话题,话题...] [宽 高]
  不给话题就查全部 10 个；不给宽高查电脑 1440×900，手机用 390 844。
查什么（任何一条不过，退出码为 1，并写明怎么改）：
  1. 页面跳动：选择、揭晓、每一章出现、三卡收拢展开时，已有内容不许移动（layout-shift 为 0）。
  2. 背景黑屏：整个流程里，每一帧都要有一幅画完整显示（不透明且已解码），不能露出底色。
  3. 称号卡方块光晕：卡片外 100px 以内，不许有会裁掉光晕的祖先（overflow 不是 visible）；裁在屏幕边上的不算。
  4. 演示链接（?demo=）不许动正式进度：走完一遍后，正式进度原样还在。
  5. 闪烁：满屏大图层一多、或大图层每帧重画，显卡来不及画就会一块块闪黑（截图看不出来，要数层）。
     每一章停 2 秒、期间鼠标一直在划，面积超过半屏的图层重画不许超过 5 次；油画层同一帧最多 3 层在台上；
     每一章进场的 3.6 秒里，超过 12% 屏幕的图层重画不许超过 20 次（数字滚动、进度条增长不能逐帧重画卡片）；
     停在一章里滚轮上下轻抖时，油画层不许上台下台（display 切换会让整屏重画）。
  6. 首页河岸也查第 5 条：鼠标在画上划过房子、水面和彩蛋（刘看山跟着走、房子一栋栋亮起），大图层同样不许反复重画。
"""
import sys, json
from playwright.sync_api import sync_playwright

ALL = 'ai-programmer,ebook-paper,ev-replace,five-g,guoman-dasheng,liuliang-film,luckin-fraud,online-edu,self-driving,takeout-cooking'
base = sys.argv[1]
topics = (sys.argv[2] if len(sys.argv) > 2 else ALL).split(',')
W = int(sys.argv[3]) if len(sys.argv) > 3 else 1440
H = int(sys.argv[4]) if len(sys.argv) > 4 else 900
mobile = W < 700

INJ = """
window.__ls=[]; window.__blank=[]; window.__mark='start';
new PerformanceObserver(l=>{ for(const e of l.getEntries()){ if(e.value<0.0005) continue;
  window.__ls.push({m:window.__mark, v:+e.value.toFixed(4), src:(e.sources||[]).slice(0,2).map(s=>{const n=s.node; return n&&n.nodeType===1?(n.tagName.toLowerCase()+'.'+[...n.classList].join('.')):'?'})}) } }).observe({type:'layout-shift',buffered:false});
window.__live=0; window.__flip=0;
new MutationObserver(ms=>{ for(const m of ms){ const t=m.target; if(t.classList&&t.classList.contains('stage-layer')&&((m.oldValue||'').includes('off')!==t.classList.contains('off'))) window.__flip++; } }).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class'],attributeOldValue:true});
(function f(){
  const st=document.querySelector('.stage');
  if(st){ const n=st.querySelectorAll('.stage-layer:not(.off)').length; if(n>window.__live) window.__live=n; }
  if(st){ const ok=[...st.querySelectorAll('.stage-layer')].some(l=>+getComputedStyle(l).opacity>0.5 && !l.classList.contains('wait') && l.querySelector('img')?.complete);
    if(!ok) window.__blank.push(window.__mark); }
  requestAnimationFrame(f); })();
"""
GLOW = """() => { const c=document.querySelector('.tu-card'); if(!c) return null; const r=c.getBoundingClientRect(); const bad=[];
  for(let p=c.parentElement; p && !p.classList.contains('tu'); p=p.parentElement){ const s=getComputedStyle(p);
    if(s.overflow!=='visible'){ const q=p.getBoundingClientRect();
      const g=[]; if(q.left>0.5) g.push(r.left-q.left); if(q.right<innerWidth-0.5) g.push(q.right-r.right);
      if(q.top>0.5) g.push(r.top-q.top); if(q.bottom<innerHeight-0.5) g.push(q.bottom-r.bottom);
      if(!g.length) continue; const gap=Math.min(...g);
      if(gap<100) bad.push(p.className+' 离卡片只有 '+Math.round(gap)+'px'); } }
  return bad; }"""

fails = []
with sync_playwright() as p:
    b = p.chromium.launch(channel="msedge", headless=True)
    ctx = b.new_context(viewport={"width": W, "height": H}, is_mobile=mobile, has_touch=mobile, device_scale_factor=2 if mobile else 1)
    # 6. 首页：鼠标划过整幅画 3 秒
    pg = ctx.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"{base}#/home"); pg.wait_for_timeout(2500)
    cdp = ctx.new_cdp_session(pg); cdp.send("DOM.getDocument", {"depth": -1}); cdp.send("LayerTree.enable"); tree = {}
    cdp.on("LayerTree.layerTreeDidChange", lambda e: tree.__setitem__('l', e.get('layers') or []))
    pg.wait_for_timeout(300); a = {l['layerId']: l.get('paintCount', 0) for l in tree.get('l', [])}
    if mobile:
        for k in range(6): pg.mouse.click(W * (0.15 + 0.13 * k), H * (0.45 + 0.08 * (k % 3))); pg.wait_for_timeout(500)
    else:
        for k in range(15): pg.mouse.move(W * (0.06 + 0.06 * k), H * (0.25 + 0.1 * (k % 6)), steps=5); pg.wait_for_timeout(200)
    pg.wait_for_timeout(400); hot = []
    for l in tree.get('l', []):
        n = l.get('paintCount', 0) - a.get(l['layerId'], 0)
        if l.get('drawsContent') and l['width'] * l['height'] > W * H * 0.5 and n > 5:
            try:
                d = cdp.send("DOM.describeNode", {"backendNodeId": l['backendNodeId']})['node']; at = d.get('attributes', [])
                nm = d['nodeName'].lower() + '.' + (at[at.index('class') + 1] if 'class' in at else '')
            except Exception: nm = '?'
            hot.append(f"{nm} 3 秒重画 {n} 次")
    print(f"== 首页 常重画的大层 {len(hot)} 个，报错 {errs}")
    for x in hot: fails.append(f"首页 {x}：悬停和走路只许改 transform 和 opacity（river.css 的 rv-lit/rv-shade/rv-kan），别在大层上改滤镜、背景或尺寸")
    if errs: fails.append(f"首页 页面报错 {errs}")
    pg.close()
    for tp in topics:
        pg = ctx.new_page(); pg.set_default_timeout(60000); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(base); pg.evaluate("localStorage.clear()")
        REAL = '{"done":{"five-g":{"pick":"x","ok":true,"conf":"八成","at":1}},"order":["five-g"],"watch":[],"pos":7}'
        pg.evaluate(f"localStorage.setItem('boomerang.v1', {json.dumps(REAL)})")
        pg.goto(f"{base}?demo=up#/t/{tp}"); pg.reload(); pg.wait_for_timeout(2500)
        pg.evaluate(INJ); M = lambda m: pg.evaluate(f"window.__mark={json.dumps(m)}")
        cdp = ctx.new_cdp_session(pg); cdp.send("DOM.getDocument", {"depth": -1}); cdp.send("LayerTree.enable"); tree = {}
        cdp.on("LayerTree.layerTreeDidChange", lambda e: tree.__setitem__('l', e.get('layers') or []))
        hot = []
        def busy(tag):
            pg.wait_for_timeout(300); a = {l['layerId']: l.get('paintCount', 0) for l in tree.get('l', [])}; f0 = pg.evaluate("window.__flip")
            # 这 2 秒里鼠标一直在画面上划，滚轮上下轻轻抖（试玩时出过鼠标一动就闪、停在章节顶上一抖就闪）
            for k in range(8): pg.mouse.move(W * (0.2 + 0.08 * k), H * (0.3 + 0.05 * (k % 3)), steps=6); pg.mouse.wheel(0, 30 if k % 2 == 0 else -30); pg.wait_for_timeout(200)
            fl = pg.evaluate("window.__flip") - f0
            if fl: hot.append(f"{tag} 停着轻轻滚动时整屏油画上台下台 {fl} 次（motion.ts shotStage 交界处要留余量、预备的那幅要稳，别来回切 off）")
            pg.wait_for_timeout(400)
            for l in tree.get('l', []):
                n = l.get('paintCount', 0) - a.get(l['layerId'], 0)
                if l.get('drawsContent') and l['width'] * l['height'] > W * H * 0.5 and n > 5:
                    try:
                        d = cdp.send("DOM.describeNode", {"backendNodeId": l['backendNodeId']})['node']; at = d.get('attributes', [])
                        nm = d['nodeName'].lower() + '.' + (at[at.index('class') + 1] if 'class' in at else '')
                    except Exception: nm = '?'
                    hot.append(f"{tag} {nm} 2 秒重画 {n} 次")
        M('选择'); pg.locator(".papers.live .paper").nth(1).click(); pg.wait_for_timeout(400)
        M('把握'); pg.locator(".conf button").nth(1).click()
        M('平地起高楼到揭晓'); pg.wait_for_timeout(2200); busy('平地起高楼'); pg.wait_for_selector("#ch-1 .next-row .btn", timeout=60000); pg.wait_for_timeout(1500); busy('揭晓')
        glow = None
        for ch in range(1, 6):
            M(f'第{ch + 1}章'); a0 = {l['layerId']: l.get('paintCount', 0) for l in tree.get('l', [])}
            pg.locator(f"#ch-{ch} .next-row .btn").first.click(); pg.wait_for_timeout(3600)
            # 新一章进场的这 3.6 秒：卡片落下、数字滚动时，卡片所在的图层不许每帧重画（试玩时出过“当年的赞”那屏闪）
            for l in tree.get('l', []):
                n = l.get('paintCount', 0) - a0.get(l['layerId'], 0)
                if l.get('drawsContent') and l['width'] * l['height'] > W * H * 0.12 and n > 20:
                    hot.append(f"第{ch + 1}章进场 {l['width']:.0f}×{l['height']:.0f} 的图层 3.6 秒重画 {n} 次（数字要用 motion.ts countNum 的滚动竖条，进度条用 scaleX，别逐帧改文字或宽度）")
            # 称号卡弹出时先等它的入场动画（一次性的翻牌）走完再数，收下后再数这一章
            if pg.locator(".tu").count():
                pg.wait_for_timeout(2500); glow = pg.evaluate(GLOW); pg.wait_for_timeout(3000); busy("称号卡")
                pg.locator(".tu-actions .btn").nth(2).click(); pg.wait_for_timeout(600)
            busy(f'第{ch + 1}章')
        if pg.locator(".deck.row .tcard").count():
            M('三卡收拢'); pg.locator(".deck.row .tcard").nth(1).click(); pg.wait_for_timeout(1800)
            M('展开'); pg.locator(".reopen").click(); pg.wait_for_timeout(1400)
        ls = pg.evaluate("window.__ls"); blank = pg.evaluate("window.__blank"); live = pg.evaluate("window.__live")
        if pg.evaluate("localStorage.getItem('boomerang.v1')") != REAL:
            fails.append(f"{tp} 演示链接改了正式进度：?demo= 只能读写演示那份记录（store.ts 的 KEY），不能清空或写正式进度")
        print(f"== {tp} 跳动 {len(ls)} 处，无画的帧 {len(blank)} 帧，称号卡光晕 {'未弹出' if glow is None else ('通过' if not glow else glow)}，台上最多 {live} 幅画，常重画的大层 {len(hot)} 个，报错 {errs}")
        for x in hot: fails.append(f"{tp} {x}：动画只许改 transform 和 opacity（不要动 background-position、渐变里的变量、滤镜），会变的小东西单独一层（will-change），别挂在油画层里")
        if live > 3: fails.append(f"{tp} 同一帧有 {live} 幅画在台上：不在台上的画加 off（motion.ts update 里只留此刻的和下一幅）")
        for e in ls: fails.append(f"{tp} 在「{e['m']}」时 {e['src']} 跳动 {e['v']}：新内容出现前先给这一屏定高（topic.ts 的 pin/hold），或给变化的元素预留最终尺寸")
        if blank: fails.append(f"{tp} 在「{sorted(set(blank))}」共 {len(blank)} 帧没有画：同一层不要换图，新画要先解码好再显示（motion.ts shotStage 的 layerOf）")
        if glow: fails.append(f"{tp} 称号卡光晕会被裁成方块：{glow}，把这层的 overflow 去掉或让它铺满整屏")
        if errs: fails.append(f"{tp} 页面报错 {errs}")
        pg.close()
    b.close()

if fails:
    print("\n不通过："); [print(" -", f) for f in fails]; sys.exit(1)
print("\n全部通过")
