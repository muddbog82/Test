from homeassistant import config_entries


class Flow(config_entries.ConfigFlow, domain="rv_lights_sim"):
    async def async_step_import(self, data):
        await self.async_set_unique_id("rv_lights_sim")
        self._abort_if_unique_id_configured()
        return self.async_create_entry(title="RV Lights Simulator", data={})
