import { EmbedBuilder } from 'discord.js';
import type { BrandingDefinition } from './types.js';

export const clipText = (value: string, maxLength: number): string =>
  value.length > maxLength ? `${value.slice(0, maxLength - 3)}...` : value;

export const quoteText = (value: string): string =>
  value
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');

export const codeText = (value: string): string => `\`${value}\``;

export const infoLine = (label: string, value: string): string => `**${label}:** ${value}`;

export const sectionBlock = (title: string, body: string): string => `**${title}**\n${body}`;

export const joinBlocks = (...blocks: Array<string | undefined>): string =>
  blocks
    .filter((block): block is string => Boolean(block && block.trim().length > 0))
    .join('\n\n');

export const chunkTextLines = (lines: string[], maxLength = 900): string[] => {
  const chunks: string[] = [];
  let currentChunk = '';

  for (const line of lines) {
    const nextChunk = currentChunk.length > 0 ? `${currentChunk}\n${line}` : line;

    if (nextChunk.length > maxLength && currentChunk.length > 0) {
      chunks.push(currentChunk);
      currentChunk = line;
      continue;
    }

    currentChunk = nextChunk;
  }

  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }

  return chunks;
};

export const buildEmbedFrame = (input: {
  branding: BrandingDefinition;
  color: number;
  title: string;
  description: string;
  footerTag: string;
  timestamp?: boolean | Date;
}): EmbedBuilder => {
  const embed = new EmbedBuilder()
    .setColor(input.color)
    .setTitle(input.title)
    .setDescription(input.description)
    .setFooter({ text: `${input.branding.footerText} • ${input.footerTag}` });

  if (input.timestamp) {
    embed.setTimestamp(input.timestamp instanceof Date ? input.timestamp : new Date());
  }

  return embed;
};
