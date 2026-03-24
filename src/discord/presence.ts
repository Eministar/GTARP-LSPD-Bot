import { ActivityType, type Client } from 'discord.js';
import type { BotPresenceConfig } from '../types.js';

const mapActivityType = (activityType: BotPresenceConfig['activityType']): ActivityType => {
  switch (activityType) {
    case 'playing':
      return ActivityType.Playing;
    case 'listening':
      return ActivityType.Listening;
    case 'competing':
      return ActivityType.Competing;
    case 'watching':
    default:
      return ActivityType.Watching;
  }
};

export const applyConfiguredPresence = (client: Client<true>, config: BotPresenceConfig): void => {
  client.user.setPresence({
    activities: [
      {
        name: config.activityText,
        type: mapActivityType(config.activityType),
      },
    ],
    status: config.status,
  });
};
