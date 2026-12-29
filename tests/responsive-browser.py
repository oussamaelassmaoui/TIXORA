"""Run after npm run build:serv00; Python playwright + Chromium required.
All data synthetic, no connection to Laravel production. Tests real Next pages."""
import json, os, subprocess, threading, time, socket, urllib.request, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
if "--http" not in sys.argv:
    from playwright.sync_api import sync_playwright

ID="12345678-1234-4234-8234-123456789abc"
LONG="Conférence internationale — " + "Organisation et communication événementielle "*4
WORD="Reference"+ "X"*105
LOC={"fr":LONG,"ar":"مؤتمر دولي للتنظيم والتواصل الثقافي "*6}
PROF={"slug":"test-organisateur","name":WORD[:100],"logo":None,"verified":True,"description":LONG,"city":WORD[:90],"country":"Maroc","cover":None,"website":"https://example.invalid/"+WORD,"instagram":"","facebook":"","tiktok":"","contactEmail":WORD+"@example.invalid","phone":"","total":1,"upcoming":1}
CAT={"id":"music","fr":"Musique "+WORD[:60],"ar":"موسيقى","icon":"music","color":"purple","active":True,"position":1}
EV={"id":ID,"title":LOC,"description":LOC,"city":LOC,"venue":LOC,"date":"2027-01-02","image":"/images/music.jpg","price":100000,"capacity":1000,"remaining":990,"status":"published","category":"music","category_label":{"fr":"Concert","ar":"حفلة"},"organizerProfile":PROF,"organizer_name":WORD,"organizer_id":2,"is_featured":True,"ticket_categories":[{"id":"std","fr":WORD[:80],"ar":"عادي","price":100000,"remaining":990,"capacity":1000}],"category_mode":"independent","seating_mode":"choice"}
ORDER={"id":ID,"eventId":ID,"customer":WORD,"email":WORD+"@example.invalid","quantity":1,"unitPrice":100000,"method":"cash","status":"paid","date":"2026-12-29","paidDate":"2026-12-29","ticketEmailStatus":"sent"}
DATA={"eventCategories":[CAT],"events":[EV],"orders":[ORDER],"checked":[],"staff":[{"id":"2","name":WORD,"email":WORD+"@example.invalid","role":"scanner","active":True,"accountReady":True}],"ticketRecords":[{"id":1,"createdAt":"2026-12-28T10:00:00Z","code":"A"*48,"orderId":ID,"used":True,"checkedAt":"2026-12-29T10:00:00Z"},{"id":2,"createdAt":"2026-12-29T11:00:00Z","code":"B"*48,"orderId":ID,"used":False}],"today":"2026-12-29","refunds":[],"promos":[]}
PE={"id":ID,"title":LONG,"client":WORD,"client_email":WORD+"@example.invalid","client_phone":"","category":LONG,"date":"2026-12-29","time":"20:00","venue":LONG,"capacity":50,"price_cents":10000000,"release_percent":55,"status":"draft","phase":"in_progress","today":"2026-12-29","design":{"theme":"modern","accent":"#a78bfa","message":LONG,"format":"a5","orientation":"portrait","locale":"fr","show_table":True,"show_places":True,"show_brand":True},"background":False,"paid_cents":6000000,"unlocked":True,"guest_count":1,"places":2,"entered":0,"issued":1}
G={"id":ID,"name":WORD,"email":WORD+"@example.invalid","phone":"","category":LONG,"table_name":WORD[:40],"places":2,"issued":1,"entered":0,"revoked_at":None,"email_status":"sent"}
PAY={"id":ID,"amount_cents":6000000,"method":"cash","reference":WORD,"created_at":"2026-12-29 12:00","voided_at":None,"void_reason":None}
BUS={"can_void":True,"identity":{"issuer":WORD,"address":LONG,"identifier":WORD},"reminders_enabled":False,"logo":False,"tables":[{"id":ID,"name":WORD[:40],"capacity":10,"x":0,"y":100}],"expenses":[{"id":ID,"label":WORD,"provider":LONG,"contact":WORD,"amount_cents":1000,"paid":False,"voided_at":None}],"tasks":[{"id":ID,"label":WORD,"owner":LONG,"due_date":"2027-01-02","done":False}],"documents":[{"id":ID,"kind":"quote","number":WORD,"created_at":"2026-12-29"}],"templates":[{"id":ID,"name":WORD}],"history":[PE],"confirmed":0,"pending":1,"declined":0,"expenses_cents":1000,"spent_cents":0}
FE={"id":ID,"title":LOC,"date":"2027-01-02","organizer":WORD,"rateBps":1000}
FIN={**FE,**{k:10000000 for k in ["grossCents","netCents","availableCents","commissionCents","organizerShareCents","commissionAvailableCents","organizerAvailableCents","platformRoomCents","organizerRoomCents"]},**{k:0 for k in ["refundedCents","pendingRefundCents","platformRecordedCents","organizerRecordedCents","platformExcessCents","organizerExcessCents"]},"rateLocked":False,"rateHistory":[],"settlements":[]}
MAP={"mode":"choice","rowSize":30,"holdMinutes":1440,"locked":False,"seats":[{"id":str(i),"categoryId":"std","zone":0,"row":1,"number":i,"label":f"R1-{i}","state":"available"} for i in range(1,31)]}
def payload(path,role="admin"):
    path=path.split("?")[0].removeprefix("/api/")
    return {"events":[EV],"event-categories":[CAT],"admin/me":{"id":1,"name":WORD,"role":role},"admin/data":DATA,"admin/check-ins":[{"id":1,"customer":WORD,"event":LOC,"operator":WORD,"checkedAt":"2026-12-29T12:00:00Z"}],"admin/private-events":[PE],"admin/private-events/"+ID:{"event":PE,"guests":[G],"payments":[PAY],"scanners":[{"id":2,"name":WORD}],"assigned":[2],"can_reopen":False},"admin/private-business/"+ID:BUS,"admin/private-scan":[PE],"admin/finance":[FE],"admin/finance/"+ID:FIN,"admin/organizer-profiles":[{"id":2,"accountName":WORD,"active":True,"profile":{**PROF,"published":True,"adminHidden":False}}],"admin/events/"+ID+"/seating":MAP,"admin/security":{"logs":[]},"admin/translation-usage":{"enabled":True,"configured":True,"month":"2026-12","used":2,"requests":1,"limit":100,"remaining":98,"blocked":False},"customer/orders":{"email":WORD+"@example.invalid","today":"2026-12-29","orders":[{"id":ID,"quantity":1,"amount":100000,"status":"paid","createdAt":"2026-12-29T12:00:00Z","category":EV["ticket_categories"][0],"event":EV,"tickets":[{"code":WORD,"used":False,"seatLabel":WORD}]}]},"private-rsvp":{"title":LONG,"date":"2026-12-29","time":"20:00","venue":WORD,"places":2,"response":"pending"},"organizers":[PROF],"organizers/test-organisateur":{"profile":PROF,"past":[]},"visitor-country":{"country":"MA"},"events/"+ID+"/seats":MAP}.get(path)
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        v=payload(self.path); self.send_response(200 if v is not None else 404); self.send_header("Content-Type","application/json"); self.end_headers(); self.wfile.write(json.dumps(v).encode())
    def log_message(self,*args): pass
server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
with socket.socket() as s: s.bind(("127.0.0.1",0)); port=s.getsockname()[1]
base=f"http://127.0.0.1:{port}"
env={**os.environ,"LARAVEL_API_URL":f"http://127.0.0.1:{server.server_port}/api"}
env.pop("EVENTORA_PUBLIC_ORIGIN",None)
app=subprocess.Popen(["node","node_modules/next/dist/bin/next","start","--hostname","127.0.0.1","--port",str(port)],env=env,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
failures=[]; checks=0
try:
    for _ in range(100):
        try: urllib.request.urlopen(base+"/robots.txt",timeout=1); break
        except Exception: time.sleep(.15)
    if "--http" in sys.argv:
        for locale in ("fr","ar"):
            for path,marker in [("", "public-home"), ("/account","customer-main"), ("/events/"+ID,"seo-event-card"), ("/organisateurs","org-page"), ("/organisateurs/test-organisateur","org-profile"), ("/rsvp","private-rsvp"), ("/admin","admin-app")]:
                with urllib.request.urlopen(base+"/"+locale+path,timeout=10) as response:
                    assert response.status==200
                    html=response.read().decode()
                    assert marker in html,(locale,path,marker)
                    assert 'dir="'+("rtl" if locale=="ar" else "ltr")+'"' in html
                    checks+=1
            with urllib.request.urlopen(base+"/pro/"+locale,timeout=10) as response:
                assert response.status==200 and "admin-app" in response.read().decode()
                checks+=1
        for filename in ("offline-fr.html","offline-ar.html","pro-offline-fr.html","pro-offline-ar.html"):
            with urllib.request.urlopen(base+"/pwa/"+filename,timeout=10) as response:
                assert response.status==200 and 'width=device-width' in response.read().decode()
                checks+=1
        print(f"HTTP smoke: {checks} routes (FR/AR, local fixture API) OK",flush=True)
        sys.exit(0)
    with sync_playwright() as p:
        browser=p.chromium.launch(**({"executable_path":os.environ["CHROMIUM"]} if "CHROMIUM" in os.environ else {}),args=["--no-sandbox"])
        for locale,width in [(l,w) for l in ("fr","ar") for w in (320,390,768,1024,1440)]:
            ctx=browser.new_context(viewport={"width":width,"height":850},service_workers="block")
            pg=ctx.new_page(); role="admin"
            def route(r):
                v=payload(r.request.url.split(base,1)[-1],role)
                if v is None: r.fulfill(status=404,json={"message":"Fixture not supplied"})
                else: r.fulfill(json=v)
            pg.route(base+"/api/**",route)
            def check(label,selector=None):
                global checks
                if selector: pg.locator(selector).first.wait_for(state="visible",timeout=5000)
                pg.wait_for_timeout(80)
                m=pg.evaluate("""() => ({w:document.documentElement.clientWidth,s:document.documentElement.scrollWidth, panels:[...document.querySelectorAll('.a-private-panel,.a-finance-select,.a-private-event-list>button,.a-finance-controls,.a-form-grid')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&e.scrollWidth>e.clientWidth+3}).map(e=>e.className), offenders:[...document.querySelectorAll('body *')].filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&(b.right>innerWidth+2||b.left<-2)&&!e.closest('.a-table-scroll,.seat-scroll,dialog:not([open])')}).slice(0,8).map(e=>e.className?.baseVal||e.className||e.tagName)})""")
                checks+=1
                if m["s"]>m["w"]+2 or m.get("panels"): failures.append((locale,width,label,m)); print("OVERFLOW",locale,width,label,m,flush=True)
            def go(path): pg.goto(base+path,wait_until="domcontentloaded")
            go("/"+locale); check("home",".event-card"); pg.locator(".event-image").first.click(); check("booking","dialog[open]"); pg.keyboard.press("Escape")
            go("/"+locale+"/account"); check("account",".customer-order")
            go("/"+locale+"/events/"+ID); check("event",".seo-event-card")
            go("/"+locale+"/organisateurs"); check("directory",".org-card")
            go("/"+locale+"/organisateurs/test-organisateur"); check("organizer",".org-profile")
            go("/"+locale+"/rsvp#"+"a"*64); check("rsvp","h2")
            go("/"+locale+"/admin"); pg.locator(".a-content").wait_for()
            nav=pg.locator(".a-sidebar nav .a-nav-item")
            for i in range(nav.count()):
                if not nav.nth(i).is_visible(): pg.locator(".a-menu").click()
                name=nav.nth(i).inner_text(); nav.nth(i).click()
                if "privés" in name or "الخاصة" in name:
                    check("private list",".a-private-event-list button"); pg.locator(".a-private-event-list button").first.click(); pg.locator('[role=tab]').first.wait_for()
                    for j in range(5):
                        pg.locator('[role=tab]').nth(j).click(); check("private "+str(j))
                        if j==4:
                            pg.locator(".a-private-panel .a-private-actions button").filter(has_text="RSVP").first.wait_for()
                            buttons=pg.locator(".a-private-panel .a-private-actions").filter(has=pg.get_by_role("button",name="RSVP",exact=True)).first.locator("button")
                            for k in range(5): buttons.nth(k).click(); check("business "+str(k))
                else:
                    if "financier" in name.lower() or "المالي" in name: check(name,".a-finance-grid")
                    elif "salle" in name.lower() or "المقاعد" in name: check(name,".a-seating")
                    elif "organisateurs" in name.lower() or "المنظمين" in name: check(name,".org-editor")
                    else: check(name)
                    if pg.locator(".a-table--tickets").count():
                        assert pg.locator(".a-table--tickets tbody .a-ticket-code").first.inner_text()=="B"*48
                    for table in pg.locator(".a-table").all():
                        violations=table.evaluate("""table => [...table.querySelectorAll('.a-status,.a-method,.a-small-action,.a-nowrap')].filter(el => {
                          const style=getComputedStyle(el);
                          return style.whiteSpace!=='nowrap' || el.scrollWidth>el.clientWidth+2;
                        }).map(el=>el.innerText)""")
                        if violations: failures.append((locale,width,name,"broken compact labels",violations))
            go("/pro/"+locale); check("pro overview",".a-content")
            role="scanner"; go("/pro/"+locale); check("controller",".a-controller-history")
            ctx.close()
            print("done",locale,width,flush=True)
        browser.close()
finally:
    app.terminate(); server.shutdown()
print(f"{checks} checks, {len(failures)} overflows")
if failures: raise SystemExit(1)
