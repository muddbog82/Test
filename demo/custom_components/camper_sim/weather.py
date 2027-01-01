from homeassistant.components.weather import WeatherEntity
from homeassistant.const import UnitOfTemperature

from . import DOMAIN


async def async_setup_platform(hass, config, async_add_entities, discovery_info=None):
    async_add_entities([SimWeather(hass.data[DOMAIN])])


class SimWeather(WeatherEntity):
    _attr_should_poll = False
    _attr_name = "Forecast Home"
    _attr_unique_id = "forecast_home"
    _attr_native_temperature_unit = UnitOfTemperature.FAHRENHEIT
    entity_id = "weather.forecast_home"

    def __init__(self, sim):
        self.sim = sim

    async def async_added_to_hass(self):
        self.sim.entities["temperature"] = self

    @property
    def available(self):
        return "temperature" not in self.sim.offline

    @property
    def condition(self):
        return "sunny"

    @property
    def native_temperature(self):
        return self.sim.values["temperature"]
