const chatService = require('../services/chatService');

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

const CSV_HEADERS = [
  'id', 'channel', 'participantName', 'participantId',
  'status', 'assignedTo', 'createdAt', 'updatedAt', 'lastMessage',
];

const buildCsvRow = (conv) => rowToCsv([
  conv.id,
  conv.channel,
  conv.name,
  conv.participantId,
  conv.status,
  conv.assignedToMember || '',
  conv.createdAt,
  conv.updatedAt || conv.createdAt,
  conv.lastMessage,
]);

exports.exportConversationsCsv = async (request, reply) => {
  try {
    const { from, to, channel, status } = request.query || {};
    const rows = await chatService.fetchConversationsForExport({ from, to, channel, status });

    const dateTag = new Date().toISOString().slice(0, 10);
    const filename = `conversations-${dateTag}.csv`;

    const csvLines = [CSV_HEADERS.join(','), ...rows.map(buildCsvRow)];
    const csvBody  = csvLines.join('\r\n');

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
