from homeassistant.components.sensor import SensorDeviceClass, SensorEntity, SensorStateClass
from homeassistant.const import UnitOfTemperature

from .entity import SimRelay


async def async_setup_entry(hass, entry, async_add_entities):
    async_add_entities([
        SimTemp(hass, "Refrigerator"),
        SimTemp(hass, "Freezer"),
        SimTemp(hass, "Bedroom Thermohygrometer"),
    ])


class SimTemp(SimRelay, SensorEntity):
    _attr_device_class = SensorDeviceClass.TEMPERATURE
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_native_unit_of_measurement = UnitOfTemperature.FAHRENHEIT

    def __init__(self, hass, device):
        self.setup(hass, "sensor", device, "Kitchen", device, None)
        self._attr_name = "Temperature"

    @property
    def native_value(self):
        return self.sim["temps"].get(self.key, 68.0)
