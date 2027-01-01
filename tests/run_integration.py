"""Run the generator controller against simulated hardware in a real Home Assistant.

Usage: python tests/run_integration.py [/path/to/hass]

Fixed timings are shortened in a temporary copy of the custom templates.
"""

import asyncio
from datetime import datetime, timedelta
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import time
from zoneinfo import ZoneInfo

import aiohttp

ROOT = Path(__file__).resolve().parents[1]
PORT = int(os.environ.get("HA_TEST_PORT", "8125"))
BASE = f"http://127.0.0.1:{PORT}"
TZ = "America/Chicago"
FAST = {
    "start_pulse": 0.6, "prime_pulse": 0.2, "stop_pulse": 1.0, "prime_wait": 2, "start_wait": 3,
    "stop_wait": 2, "running_debounce": 0.8, "lost_debounce": 1.5, "one_leg_debounce": 1.5,
    "shore_unsafe_debounce": 1.5, "shore_restored_debounce": 2, "battery_debounce": 1.5,
    "battery_cooldown": 8, "stale_after": 8, "unavailable_alert": 3,
    "relay_watchdog": 2.5, "restart_wait": 10,
}


def prepare(cfg: Path):
    (cfg / "packages").mkdir()
    (cfg / "custom_templates").mkdir()
    shutil.copy(ROOT / "packages/generator_control.yaml", cfg / "packages")
    shutil.copytree(ROOT / "demo/custom_components", cfg / "custom_components")
    tpl = (ROOT / "custom_templates/generator_control.jinja").read_text()
    for k, v in FAST.items():
        tpl, n = re.subn(rf"'{k}': [0-9.]+", f"'{k}': {v}", tpl)
        assert n == 1, k
    (cfg / "custom_templates/generator_control.jinja").write_text(tpl)
    (cfg / "configuration.yaml").write_text(
        f"homeassistant:\n  unit_system: us_customary\n  time_zone: {TZ}\n"
        f"  packages: !include_dir_named packages\napi:\nwebsocket_api:\npersistent_notification:\n"
        f"frontend:\nhttp:\n  server_port: {PORT}\ncamper_sim:\n"
    )


class HA:
    def __init__(self, hass, cfg):
        self.hass, self.cfg = hass, cfg
        self.alerts = []
        self.token = None

    async def boot(self):
        self.proc = subprocess.Popen([self.hass, "-c", str(self.cfg)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.s = aiohttp.ClientSession()
        for _ in range(120):
            try:
                async with self.s.get(BASE + "/manifest.json") as r:
                    if r.status == 200:
                        break
            except aiohttp.ClientError:
                pass
            await asyncio.sleep(1)
        cid = BASE + "/"
        if self.token is None:
            async with self.s.post(BASE + "/api/onboarding/users", json={
                "client_id": cid, "name": "Test", "username": "test", "password": "test-pass", "language": "en"}) as r:
                code = (await r.json())["auth_code"]
            async with self.s.post(BASE + "/auth/token", data={"grant_type": "authorization_code", "code": code, "client_id": cid}) as r:
                self.token = await r.json()
            for step, body in (("core_config", {}), ("analytics", {}), ("integration", {"client_id": cid, "redirect_uri": cid})):
                async with self.s.post(BASE + "/api/onboarding/" + step, json=body, headers=self.h):
                    pass
        else:
            async with self.s.post(BASE + "/auth/token", data={
                "grant_type": "refresh_token", "refresh_token": self.token["refresh_token"], "client_id": cid}) as r:
                self.token["access_token"] = (await r.json())["access_token"]
        self.ws = await self.s.ws_connect(BASE + "/api/websocket")
        await self.ws.receive_json()
        await self.ws.send_json({"type": "auth", "access_token": self.token["access_token"]})
        assert (await self.ws.receive_json())["type"] == "auth_ok"
        await self.ws.send_json({"id": 1, "type": "subscribe_events", "event_type": "camper_sim_notify"})
        self.listener = asyncio.create_task(self._listen())
        await self.wait("input_boolean.generator_ready", "on", 40)

    async def _listen(self):
        async for m in self.ws:
            d = json.loads(m.data)
            if d.get("type") == "event":
                self.alerts.append(d["event"]["data"])

    @property
    def h(self):
        return {"Authorization": "Bearer " + self.token["access_token"]}

    async def halt(self):
        self.listener.cancel()
        await self.s.close()
        self.proc.terminate()
        self.proc.wait(30)

    async def st(self, e):
        async with self.s.get(f"{BASE}/api/states/{e}", headers=self.h) as r:
            return (await r.json())["state"]

    async def call(self, svc, **data):
        d, s = svc.split(".")
        async with self.s.post(f"{BASE}/api/services/{d}/{s}", json=data, headers=self.h) as r:
            assert r.status == 200, (svc, await r.text())

    async def sim(self, **kw):
        async with self.s.post(f"{BASE}/api/services/camper_sim/configure?return_response", json=kw, headers=self.h) as r:
            return (await r.json())["service_response"]

    async def wait(self, e, want, t=15):
        end = time.monotonic() + t
        while time.monotonic() < end:
            try:
                if await self.st(e) == want:
                    return
            except (KeyError, aiohttp.ClientError):
                pass
            await asyncio.sleep(0.2)
        raise AssertionError(f"{e}: expected {want}, got {await self.st(e)}; {await self.st('input_text.generator_message')}")

    async def stays(self, e, want, t):
        end = time.monotonic() + t
        while time.monotonic() < end:
            got = await self.st(e)
            assert got == want, f"{e}: expected to stay {want}, got {got}; {await self.st('input_text.generator_message')}"
            await asyncio.sleep(0.3)

    async def status(self, want, t=15):
        await self.wait("input_select.generator_status", want, t)

    async def mode(self, m):
        await self.call("input_select.select_option", entity_id="input_select.generator_mode", option=m)

    async def sel(self, e, o):
        await self.call("input_select.select_option", entity_id=f"input_select.generator_{e}", option=o)

    async def num(self, e, v):
        await self.call("input_number.set_value", entity_id=f"input_number.generator_{e}", value=v)

    async def flag(self, e, on):
        await self.call("input_boolean.turn_on" if on else "input_boolean.turn_off", entity_id=f"input_boolean.generator_{e}")

    async def ago(self, e, seconds):
        await self.call("input_datetime.set_datetime", entity_id=f"input_datetime.generator_{e}", timestamp=time.time() - seconds)

    async def quiet(self, start_in, end_in, prefix=""):
        now = datetime.now(ZoneInfo(TZ))
        for e, s in (("start", start_in), ("end", end_in)):
            await self.call("input_datetime.set_datetime", entity_id=f"input_datetime.generator_{prefix}quiet_{e}",
                            time=(now + timedelta(seconds=s)).strftime("%H:%M:%S"))

    async def start(self):
        await self.call("script.turn_on", entity_id="script.generator_start")

    async def stop(self):
        await self.call("script.generator_stop")

    async def alert(self, title, t=10):
        end = time.monotonic() + t
        while time.monotonic() < end:
            for a in self.alerts:
                if a["title"] == title:
                    return a
            await asyncio.sleep(0.2)
        raise AssertionError(f"no alert {title!r}: {[a['title'] for a in self.alerts]}")

    async def clean(self):
        await self.mode("Manual")
        await self.call("script.turn_off", entity_id=["script.generator_start", "script.generator_stop"])
        await self.call("switch.turn_off", entity_id=["switch.generator_start", "switch.generator_prime"])
        await self.sim(reset=True, drift=False, pulse_scale=0.2)
        await self.sel("status", "Off")
        await self.sel("run_reason", "None")
        await self.flag("quiet_hours", False)
        await self.flag("afternoon_quiet_hours", False)
        await self.flag("quiet_override", False)
        await self.flag("finish_during_quiet", False)
        for e in ("stopped_at", "hot_weather_at"):
            await self.ago(e, 100000)
        await asyncio.sleep(1.5)
        self.alerts.clear()


async def tests(h: HA):
    assert float(await h.st("input_number.generator_max_runtime_hours")) == 12
    assert await h.st("input_text.generator_temperature_entity") == "weather.forecast_home"
    assert float(await h.st("sensor.generator_outside_temperature")) == 78
    assert await h.st("input_boolean.generator_afternoon_quiet_hours") == "off"
    assert await h.st("input_datetime.generator_afternoon_quiet_start") == "13:00:00"
    assert await h.st("input_datetime.generator_afternoon_quiet_end") == "16:00:00"

    async def manual():
        await h.start()
        await h.status("Starting", 3)
        await h.status("Running")
        p = (await h.sim())["pulses"]
        assert [x[0] for x in p] == ["start"] and 0.5 < p[0][1] < 1.3, p
        await h.stop()
        await h.status("Off")
        p = (await h.sim())["pulses"]
        assert p[1][0] == "prime" and 0.9 < p[1][1] < 1.8, p

    async def retry():
        await h.sim(start_on_attempt=2)
        await h.start()
        await h.status("Priming")
        await h.status("Running")
        p = (await h.sim())["pulses"]
        assert [x[0] for x in p] == ["start", "prime", "start"] and p[1][1] < 0.5, p

    async def fail_start():
        await h.sim(start_on_attempt=0)
        await h.mode("Boondocking")
        await h.start()
        await h.status("Fault", 25)
        p = (await h.sim())["pulses"]
        assert [x[0] for x in p] == ["start", "prime", "start", "prime", "start"], p
        assert await h.st("input_select.generator_mode") == "Manual"
        a = await h.alert("Generator failed to start")
        assert a["data"]["push"]["sound"]["critical"] == 1 and a["data"]["channel"] == "alarm_stream"
        await h.call("script.generator_clear_fault")
        await h.status("Off")

    async def fail_stop():
        await h.sim(stops=False)
        await h.start()
        await h.status("Running")
        await h.call("script.turn_on", entity_id="script.generator_stop")
        await h.status("Fault")
        a = await h.alert("Generator failed to stop")
        assert "data" in a
        await h.call("script.generator_clear_fault")
        await h.status("Running")

    async def cancel():
        await h.sim(start_on_attempt=0)
        await h.start()
        await h.status("Priming")
        await h.stop()
        await h.status("Off")
        await asyncio.sleep(3)
        p = (await h.sim())["pulses"]
        assert [x[0] for x in p].count("start") == 1, p
        assert await h.st("switch.generator_prime") == "off"

    async def refuse():
        await h.sim(offline=["generator_l2_voltage"])
        await h.wait("binary_sensor.generator_sensors_ok", "off")
        await h.start()
        await h.stays("input_select.generator_status", "Off", 1.5)
        assert (await h.sim())["pulses"] == []

    async def stale():
        await h.sim(frozen=["shore_l1_voltage"])
        await h.wait("binary_sensor.generator_shore_sensors_ok", "off", 20)
        await h.alert("Generator sensor unavailable")
        await h.mode("Shore backup")
        await h.stays("input_select.generator_status", "Off", 6)

    async def sensor_lost_mid_start():
        await h.sim(start_on_attempt=0)
        await h.mode("Shore backup")
        await h.status("Starting")
        await h.sim(offline=["generator_l1_voltage"])
        await h.status("Off")
        assert (await h.sim())["attempts"] <= 1

    async def shore():
        await h.sim(shore_l1_voltage=120, shore_l2_voltage=120)
        await h.mode("Shore backup")
        await h.stays("input_select.generator_status", "Off", 2)
        await h.sim(shore_l2_voltage=95)
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Shore backup"
        await h.ago("started_at", 5)
        began = time.monotonic()
        await h.sim(shore_l1_voltage=120, shore_l2_voltage=120)
        await h.status("Stopping", 8)
        await h.status("Off", 8)
        assert time.monotonic() - began < 12
        assert "Shore power is back" in await h.st("input_text.generator_message")
        assert await h.st("input_select.generator_mode") == "Shore backup"

    async def shore_restore_needs_both_legs():
        await h.sim(shore_l1_voltage=120, shore_l2_voltage=120)
        await h.mode("Shore backup")
        await h.sim(shore_l2_voltage=95)
        await h.status("Running")
        # 130V is inside the fault band's safe side but outside the restore range.
        await h.sim(shore_l2_voltage=130)
        await h.stays("binary_sensor.generator_shore_restored", "off", 4)
        await h.stays("input_select.generator_status", "Running", 1)
        await h.sim(shore_l2_voltage=120)
        await asyncio.sleep(1.2)
        await h.sim(shore_l1_voltage=106)
        await h.stays("input_select.generator_status", "Running", 3)
        await h.sim(shore_l1_voltage=120, shore_l2_voltage=120)
        await h.status("Off", 8)

    async def boondock_stops_when_shore_returns():
        await h.mode("Boondocking")
        await h.sim(main_board_battery_voltage=11.3)
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Boondocking"
        await h.sim(shore_l1_voltage=120, shore_l2_voltage=121, main_board_battery_voltage=12.4)
        await h.status("Off", 8)
        assert "Shore power is back" in await h.st("input_text.generator_message")

    async def hot_stops_when_shore_returns():
        await h.flag("quiet_hours", True)
        await h.quiet(119 * 60, 600 * 60)
        await h.sim(temperature=90)
        await h.mode("Boondocking")
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Hot weather"
        await h.sim(shore_l1_voltage=119, shore_l2_voltage=120)
        await h.status("Off", 8)
        assert "Shore power is back" in await h.st("input_text.generator_message")

    async def manual_keeps_running_on_shore():
        await h.start()
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Manual"
        await h.sim(shore_l1_voltage=120, shore_l2_voltage=120)
        await h.wait("binary_sensor.generator_shore_restored", "on", 8)
        await h.stays("input_select.generator_status", "Running", 6)

    async def boondock():
        await h.mode("Boondocking")
        await h.sim(main_board_battery_voltage=11.3)
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Boondocking"
        await h.ago("started_at", 91 * 60)
        await h.status("Off")
        await h.stays("input_select.generator_status", "Off", 5)

    async def max_runtime():
        await h.mode("Shore backup")
        await h.status("Running")
        await h.ago("started_at", 11.9 * 3600)
        await h.stays("input_select.generator_status", "Running", 6)
        await h.ago("started_at", 12.1 * 3600)
        await h.status("Off")
        await h.alert("Generator reached maximum runtime")

    async def unexpected():
        await h.mode("Boondocking")
        await h.start()
        await h.status("Running")
        await h.sim(running=False)
        await h.status("Off")
        await h.alert("Generator shut down unexpectedly")

    async def one_leg():
        await h.sim(l2_dead=True)
        await h.start()
        await h.status("Running")
        a = await h.alert("Generator output on one leg only")
        assert "data" not in a
        assert await h.st("input_select.generator_status") == "Running"

    async def quiet():
        await h.quiet(-3600, 3600)
        await h.flag("quiet_hours", True)
        await h.wait("binary_sensor.generator_quiet_blocking", "on")
        await h.mode("Shore backup")
        await h.stays("input_select.generator_status", "Off", 6)
        await h.flag("quiet_override", True)
        await h.status("Running")
        await h.quiet(3600, 7200)
        await h.wait("input_boolean.generator_quiet_override", "off")
        await h.quiet(-60, 3600)
        await h.status("Off")
        await h.start()
        await h.status("Running")
        await h.stays("input_select.generator_status", "Running", 6)

    async def quiet_mid_start():
        await h.sim(start_on_attempt=0)
        await h.flag("quiet_hours", True)
        await h.quiet(3600, 7200)
        await h.mode("Shore backup")
        await h.status("Priming")
        await h.quiet(-60, 3600)
        await h.status("Off")
        assert [x[0] for x in (await h.sim())["pulses"]].count("start") == 1

    async def finish_in_quiet():
        await h.flag("finish_during_quiet", True)
        await h.mode("Shore backup")
        await h.status("Running")
        await h.quiet(-60, 3600)
        await h.flag("quiet_hours", True)
        await h.stays("input_select.generator_status", "Running", 6)

    async def hot():
        await h.flag("quiet_hours", True)
        await h.quiet(130 * 60, 600 * 60)
        await h.sim(temperature=90)
        await h.mode("Boondocking")
        await h.stays("input_select.generator_status", "Off", 6)
        await h.quiet(119 * 60, 600 * 60)
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Hot weather"
        await h.sim(temperature=70)
        await h.ago("started_at", 100 * 60)
        await h.stays("input_select.generator_status", "Running", 6)
        await h.quiet(90, 600 * 60)
        await h.status("Off")
        await h.sim(main_board_battery_voltage=11.0)
        await h.ago("stopped_at", 1000)
        await h.stays("input_select.generator_status", "Off", 6)

    async def not_hot():
        await h.flag("quiet_hours", True)
        await h.quiet(100 * 60, 600 * 60)
        await h.sim(temperature=84)
        await h.mode("Boondocking")
        await h.stays("input_select.generator_status", "Off", 6)
        await h.num("hot_temperature", 80)
        await h.status("Running")
        await h.num("hot_temperature", 85)

    async def hot_extends_charge():
        await h.flag("quiet_hours", True)
        await h.quiet(150 * 60, 600 * 60)
        await h.sim(temperature=95, main_board_battery_voltage=11.2)
        await h.mode("Boondocking")
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Boondocking"
        await h.num("hot_lead_minutes", 180)
        await h.wait("input_select.generator_run_reason", "Hot weather")
        await h.num("hot_lead_minutes", 120)
        await h.status("Off")

    async def afternoon():
        await h.quiet(-3600, 3600, "afternoon_")
        await h.flag("afternoon_quiet_hours", True)
        await h.wait("binary_sensor.generator_quiet_blocking", "on")
        await h.mode("Shore backup")
        await h.stays("input_select.generator_status", "Off", 6)
        await h.flag("quiet_override", True)
        await h.status("Running")
        await h.quiet(3600, 7200, "afternoon_")
        await h.wait("input_boolean.generator_quiet_override", "off")
        await h.flag("finish_during_quiet", True)
        await h.quiet(-60, 3600, "afternoon_")
        await h.stays("input_select.generator_status", "Running", 6)
        await h.flag("finish_during_quiet", False)
        await h.status("Off")

    async def afternoon_has_no_precharge():
        await h.flag("quiet_hours", True)
        await h.quiet(8 * 3600, 16 * 3600)
        await h.flag("afternoon_quiet_hours", True)
        await h.quiet(60 * 60, 3 * 3600, "afternoon_")
        await h.sim(temperature=95)
        await h.mode("Boondocking")
        await h.stays("input_select.generator_status", "Off", 6)
        assert await h.st("sensor.generator_hot_weather_phase") == "idle"
        await h.flag("quiet_hours", False)
        await h.stays("input_select.generator_status", "Off", 6)

    async def hot_pauses_for_afternoon():
        await h.flag("quiet_hours", True)
        await h.flag("finish_during_quiet", True)
        await h.quiet(119 * 60, 600 * 60)
        await h.flag("afternoon_quiet_hours", True)
        await h.quiet(600, 1200, "afternoon_")
        await h.sim(temperature=92)
        await h.mode("Boondocking")
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Hot weather"
        await h.ago("hot_weather_at", 600)
        await h.quiet(-300, 1200, "afternoon_")
        await h.wait("sensor.generator_hot_weather_phase", "paused")
        await h.status("Off")
        await h.stays("input_select.generator_status", "Off", 6)
        await h.sim(temperature=70)
        await h.quiet(-300, -5, "afternoon_")
        await h.status("Running")
        assert await h.st("input_select.generator_run_reason") == "Hot weather"
        await h.quiet(90, 600 * 60)
        await h.status("Off")
        await h.stays("input_select.generator_status", "Off", 6)

    async def temperature_sensor():
        await h.call("input_text.set_value", entity_id="input_text.generator_temperature_entity", value="sensor.missing")
        await h.wait("sensor.generator_outside_temperature", "unavailable")
        async with h.s.post(f"{BASE}/api/states/sensor.outside", json={"state": "30", "attributes": {"unit_of_measurement": "°C"}}, headers=h.h):
            pass
        await h.call("input_text.set_value", entity_id="input_text.generator_temperature_entity", value="sensor.outside")
        await h.wait("sensor.generator_outside_temperature", "86.0")
        await h.call("input_text.set_value", entity_id="input_text.generator_temperature_entity", value="weather.forecast_home")

    async def watchdog():
        await h.call("switch.turn_on", entity_id="switch.generator_start")
        await h.call("switch.turn_on", entity_id="switch.generator_prime")
        await h.wait("switch.generator_start", "off", 2)
        await h.wait("switch.generator_prime", "off", 5)
        await h.wait("switch.generator_prime", "off", 1)

    for case in (manual, retry, fail_start, fail_stop, cancel, refuse, stale, sensor_lost_mid_start, shore,
                 shore_restore_needs_both_legs, boondock_stops_when_shore_returns, hot_stops_when_shore_returns,
                 manual_keeps_running_on_shore, boondock, max_runtime, unexpected, one_leg, quiet, quiet_mid_start,
                 finish_in_quiet, hot, not_hot, hot_extends_charge, afternoon, afternoon_has_no_precharge,
                 hot_pauses_for_afternoon, temperature_sensor, watchdog):
        only = os.environ.get("ONLY")
        if only and case.__name__ not in only.split(","):
            continue
        await h.clean()
        await case()
        print("ok", case.__name__, flush=True)

    if not os.environ.get("ONLY"):
        await h.clean()
        await h.sim(start_on_attempt=0)
        await h.mode("Shore backup")
        await h.status("Starting")
        await h.halt()
        await h.boot()
        await h.status("Off")
        assert await h.st("input_select.generator_mode") == "Manual"
        assert "restarted" in await h.st("input_text.generator_message")
        print("ok restart", flush=True)

        # Upgrading an existing install seeds only the afternoon defaults.
        await h.clean()
        await h.num("hot_temperature", 90)
        await h.call("input_datetime.set_datetime", entity_id="input_datetime.generator_afternoon_quiet_start", time="00:00:00")
        await h.flag("afternoon_initialized", False)
        await h.halt()
        await h.boot()
        assert await h.st("input_datetime.generator_afternoon_quiet_start") == "13:00:00"
        assert float(await h.st("input_number.generator_hot_temperature")) == 90
        print("ok upgrade", flush=True)


async def main():
    hass = sys.argv[1] if len(sys.argv) > 1 else "hass"
    cfg = Path(tempfile.mkdtemp(prefix="camper-ha-"))
    prepare(cfg)
    h = HA(hass, cfg)
    try:
        await h.boot()
        await tests(h)
    finally:
        if h.proc.poll() is None:
            await h.halt()
        log = (cfg / "home-assistant.log").read_text(errors="replace")
        bad = [l for l in log.splitlines() if re.search(r"(ERROR|WARNING).*(generator|template|script|automation)", l)]
        print(f"config kept at {cfg}")
        for l in bad:
            print(l)
        if bad:
            raise SystemExit("Home Assistant logged problems")


asyncio.run(main())
