"""Run with Python 3, playwright, Chromium, Node 24 & installed project packages."""
import asyncio
import os
from pathlib import Path
import shutil
import tempfile
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]


async def verify():
    with tempfile.TemporaryDirectory(prefix="br-browser-ws-") as directory:
        stage = Path(directory)
        shutil.copytree(ROOT / "shared", stage / "shared")
        for relative in ["client/net.js", "client/publication.js", "client/i18n.js", "client/messages.js",
                         "client/driver.js", "client/local-saves.js", "client/backend.js", "client/guest-api.js"]:
            source = ROOT / relative
            target = stage / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        (stage / "index.html").write_text('<!doctype html><html lang="de"><title>Netzwerktest</title></html>')
        process = await asyncio.create_subprocess_exec(
            "node", "--input-type=module", "-e",
            """import {createRaceServer} from './server/index.js';
            const s=createRaceServer();const a=await s.listen(0,'127.0.0.1');
            console.log(a.port);process.once('SIGTERM',async()=>{await s.close();process.exit()})""",
            cwd=ROOT,env={**os.environ, "STATIC_DIR":str(stage),"DATA_DIR":str(stage / "database")},
            stdout=asyncio.subprocess.PIPE,
        )
        try:
            port = int(await asyncio.wait_for(process.stdout.readline(), 5))
            async with async_playwright() as playwright:
                browser = await playwright.chromium.launch(executable_path=os.environ.get("CHROME_BIN",shutil.which("chromium")),
                                                          headless=True,args=["--disable-dev-shm-usage"])
                try:
                    desktop = await browser.new_context(viewport={"width":1440, "height":900})
                    tablet = await browser.new_context(viewport={"width":1194,"height":834},has_touch=True,is_mobile=True)
                    a, b = await asyncio.gather(desktop.new_page(),tablet.new_page())
                    origin = f"http://127.0.0.1:{port}"
                    await asyncio.gather(a.goto(origin), b.goto(origin))
                    connect = """async code=>{
                        localStorage.setItem('buildrace.publication.v1', 'true');
                        const {connectRoom}=await import('/client/net.js');
                        window.net=await connectRoom({name:'Browserpilot',code,settings:{format:'single'}});
                        return net.code;
                    }"""
                    code = await a.evaluate(connect, "")
                    await b.evaluate(connect, code)
                    await a.wait_for_function("net.state.players.length===2")
                    original_id = await a.evaluate("net.id")
                    course = {"schema":1, "name":"Browser-Cup", "theme":"neon", "tiles":[
                        {"id":f"line-{i}", "type":"start" if i==0 else "finish" if i==9 else "checkpoint" if i==4 else "straight",
                         **({"order":1} if i==4 else {}), "x":0, "z":i, "h":0, "rot":0} for i in range(10)]}
                    select = "track=>net.command({kind:'settings',settings:{mapId:'custom',format:'single'},track})"
                    assert not (await b.evaluate(select, course))["ok"]
                    assert (await a.evaluate(select, course))["ok"]
                    await b.wait_for_function("net.state.track.name==='Browser-Cup'")
                    assert (await a.evaluate("net.command({kind:'start'})"))["ok"]
                    await b.wait_for_function("net.state.phase==='countdown'")
                    await a.reload()
                    await a.evaluate(connect,code)
                    assert await a.evaluate("net.id") == original_id
                    assert await a.evaluate("net.state.track") == course
                    await b.wait_for_function("net.frame && net.frame.phase==='race'")
                    await b.evaluate("""window.gas=setInterval(()=>net.input({gas:1}),50)""")
                    await b.wait_for_function("net.frame.cars[net.id].speed>5")
                    await a.wait_for_function("Object.values(net.frame.cars).some(c=>c.speed>5)")
                    await b.evaluate("clearInterval(gas)")
                    await asyncio.gather(a.evaluate("net.leave()"),b.evaluate("net.leave()"))
                    print(f"PASS Chromium {browser.version}; 2 isolated contexts; custom course / countdown / reload / streamed driving; localhost.")
                finally:
                    await browser.close()
        finally:
            if process.returncode is None:
                process.terminate()
            await process.wait()


if __name__ == "__main__":
    asyncio.run(verify())
