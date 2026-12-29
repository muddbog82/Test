"""Simulated camper power hardware for trying the generator controller."""

from datetime import timedelta
import time

from homeassistant.const import EVENT_HOMEASSISTANT_STOP
from homeassistant.core import SupportsResponse, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.discovery import async_load_platform
from homeassistant.helpers.event import async_track_time_interval

DOMAIN = "camper_sim"
CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)


class Sim:
    def __init__(self, hass):
        self.hass = hass
        self.entities = {}
        self.reset_values()

    def reset_values(self):
        self.values = {
            "shore_l1_voltage": 0.0,
            "shore_l2_voltage": 0.0,
            "generator_l1_voltage": 0.0,
            "generator_l2_voltage": 0.0,
            "main_board_battery_voltage": 12.4,
            "temperature": 78.0,
        }
        self.offline = set()
        self.frozen = set()
        self.start_on_attempt = 1
        self.stops = True
        self.l2_dead = False
        self.attempts = 0
        self.drift = True
        self.pulse_scale = 1.0
        self.pulses = []

    def on(self):
        return self.values["generator_l1_voltage"] > 50 or self.values["generator_l2_voltage"] > 50

    def set_running(self, running):
        self.values["generator_l1_voltage"] = 121.0 if running else 0.0
        self.values["generator_l2_voltage"] = 120.0 if running and not self.l2_dead else 0.0

    def pulse(self, relay, length):
        self.pulses.append((relay, round(length, 2)))
        long_enough = lambda s: length >= s * self.pulse_scale * 0.6
        if relay == "start" and long_enough(3):
            self.attempts += 1
            if self.start_on_attempt and self.attempts >= self.start_on_attempt:
                self.set_running(True)
        elif relay == "prime" and long_enough(5) and self.stops:
            self.set_running(False)
            self.attempts = 0
        self.push()

    def push(self):
        for name, ent in self.entities.items():
            if name not in self.frozen and ent.hass is not None and ent.platform is not None:
                ent.async_write_ha_state()


async def async_setup(hass, config):
    sim = hass.data[DOMAIN] = Sim(hass)

    async def notify(call):
        hass.bus.async_fire("camper_sim_notify", dict(call.data))

    hass.services.async_register("notify", "mobile_app_your_phone", notify)

    async def configure(call):
        d = dict(call.data)
        if d.pop("reset", False):
            sim.reset_values()
        for key in sim.values:
            if key in d:
                sim.values[key] = float(d.pop(key))
        for key in ("offline", "frozen"):
            if key in d:
                setattr(sim, key, set(d.pop(key)))
        for key in ("start_on_attempt", "stops", "l2_dead", "drift", "pulse_scale", "attempts"):
            if key in d:
                setattr(sim, key, d.pop(key))
        if "running" in d:
            sim.set_running(bool(d.pop("running")))
        sim.push()
        return {"pulses": [list(p) for p in sim.pulses], "attempts": sim.attempts}

    hass.services.async_register(
        DOMAIN, "configure", configure, supports_response=SupportsResponse.OPTIONAL
    )

    @callback
    def tick(_now):
        if sim.drift:
            jitter = 0.4 if int(time.time()) % 2 else -0.4
            for k in ("generator_l1_voltage", "generator_l2_voltage", "shore_l1_voltage", "shore_l2_voltage"):
                if sim.values[k] > 20:
                    sim.values[k] = round(sim.values[k] + jitter, 1)
            b = sim.values["main_board_battery_voltage"]
            powered = sim.on() or sim.values["shore_l1_voltage"] > 100
            sim.values["main_board_battery_voltage"] = round(
                min(13.6, b + 0.02) if powered else max(10.5, b - (0.02 if b > 12.7 else 0.0)), 2
            )
        sim.push()

    unsub = async_track_time_interval(hass, tick, timedelta(seconds=1))
    hass.bus.async_listen_once(EVENT_HOMEASSISTANT_STOP, callback(lambda _e: unsub()))

    for platform in ("sensor", "switch", "weather"):
        hass.async_create_task(async_load_platform(hass, platform, DOMAIN, {}, config))
    return True
