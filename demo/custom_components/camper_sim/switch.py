import time

from homeassistant.components.switch import SwitchEntity

from . import DOMAIN


async def async_setup_platform(hass, config, async_add_entities, discovery_info=None):
    sim = hass.data[DOMAIN]
    async_add_entities([SimSwitch(sim, "start"), SimSwitch(sim, "prime")])


class SimSwitch(SwitchEntity):
    _attr_should_poll = False

    def __init__(self, sim, relay):
        self.sim, self.relay = sim, relay
        self._attr_name = f"Generator {relay.title()}"
        self._attr_unique_id = f"generator_{relay}"
        self.entity_id = f"switch.generator_{relay}"
        self._attr_is_on = False
        self.since = 0.0

    async def async_added_to_hass(self):
        self.sim.entities[f"generator_{self.relay}"] = self

    @property
    def available(self):
        return f"generator_{self.relay}" not in self.sim.offline

    async def async_turn_on(self, **kwargs):
        if not self._attr_is_on:
            self.since = time.monotonic()
        self._attr_is_on = True
        self.async_write_ha_state()

    async def async_turn_off(self, **kwargs):
        if self._attr_is_on:
            length = time.monotonic() - self.since
            self._attr_is_on = False
            self.async_write_ha_state()
            self.sim.pulse(self.relay, length)
