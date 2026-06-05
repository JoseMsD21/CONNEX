const chatService = require('../services/chatService');

const DEFAULT_TENANT_ID = 'default';

// UTF-8 BOM: required for Excel to correctly detect the encoding on file open
const UTF8_BOM = '﻿';

// Escapes a single CSV field value: wraps in quotes if it contains
// commas, quotes, or newlines; doubles any internal double-quotes.
const escapeCsvField = (value) => {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
};

const rowToCsv = (fields) => fields.map(escapeCsvField).join(',');

// Column order matches the spec: id, channel, status, participantName, participantId,
// assignedAgentName, messageCount, createdAt, updatedAt, lastMessage
const CSV_HEADERS = [
  'id', 'channel', 'status', 'participantName', 'participantId',
  'assignedAgentName', 'messageCount', 'createdAt', 'updatedAt', 'lastMessage',
];

const buildCsvRow = (conv) => rowToCsv([
  conv.id,
  conv.channel,
  conv.status,
  conv.name,
  conv.participantId,
  conv.assignedToMember || '',
  typeof conv.messageCount === 'number' ? conv.messageCount : '',
  conv.createdAt,
  conv.updatedAt || conv.createdAt,
  conv.lastMessage,
]);

exports.exportConversationsCsv = async (request, reply) => {
  try {
    const { from, to, channel, status } = request.query || {};
    const tenantId = request.user?.tenantId || DEFAULT_TENANT_ID;
    const rows = await chatService.fetchConversationsForExport({ tenantId, from, to, channel, status });

    // Filename in Spanish with today's date — matches the spec (conversaciones-YYYY-MM-DD.csv)
    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = `conversaciones-${dateTag}.csv`;

    const csvLines = [CSV_HEADERS.join(','), ...rows.map(buildCsvRow)];
    // BOM prepended so Excel opens the file with correct UTF-8 encoding
    const csvBody = UTF8_BOM + csvLines.join('\r\n');

    reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .status(200)
      .send(csvBody);
  } catch (error) {
    request.log.error({ err: error }, 'exportConversationsCsv error');
    reply.status(500).send({ success: false, message: 'Error al exportar conversaciones' });
  }
};
