from homeassistant.helpers.device_registry import DeviceInfo

from . import DOMAIN, slug


class SimRelay:
    _attr_should_poll = False
    _attr_has_entity_name = True

    def setup(self, hass, domain, device, device_area, name, area):
        self.sim = hass.data[DOMAIN]
        self.key = slug(name)
        self.area = area
        self._attr_name = name
        self._attr_unique_id = f"{domain}_{self.key}"
        self.entity_id = f"{domain}.{self.key}"
        self._attr_device_info = DeviceInfo(identifiers={(DOMAIN, slug(device))}, name=device, suggested_area=device_area)
        self.sim["entities"][self.entity_id] = self

    @property
    def is_on(self):
        return self.sim["state"].get(self.key, False)

    @property
    def available(self):
        return self.entity_id not in self.sim["offline"]

    def _set(self, value):
        self.sim["state"][self.key] = value
        for e in self.sim["entities"].values():
            if e.key == self.key:
                e.async_write_ha_state()

    async def async_turn_on(self, **kwargs):
        self._set(True)

    async def async_turn_off(self, **kwargs):
        self._set(False)
