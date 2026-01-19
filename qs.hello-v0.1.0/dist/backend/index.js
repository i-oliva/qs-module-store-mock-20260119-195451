'use strict';

module.exports = {
  async registerBackend(coreSystem, ctx) {
    if (coreSystem.commands && typeof coreSystem.commands.register === 'function') {
      coreSystem.commands.register({
        commandId: 'urn:qself:cmd:hello:greet:v1',
        version: '1.0.0',
        description: 'Demo command: emits qs.hello.greeting.v1 and returns a message',
        mutating: true,
        inputSchema: {
          type: 'object',
          properties: {
            message: { type: 'string' },
            emitEvent: { type: 'boolean' },
          },
          additionalProperties: false,
        },
        outputSchema: {
          type: 'object',
          properties: {
            message: { type: 'string' },
          },
          required: ['message'],
          additionalProperties: false,
        },
        handler: async (input, commandCtx) => {
          const message =
            input && typeof input.message === 'string' && input.message.trim().length > 0
              ? input.message.trim()
              : 'Hello from qs.hello (command)';

          const emitEvent = input && typeof input.emitEvent === 'boolean' ? input.emitEvent : true;
          if (emitEvent) {
            await commandCtx.core.events.append({
              eventType: 'qs.hello.greeting.v1',
              payload: { message, transport: 'command' },
              source: 'qs.hello',
              tags: ['hello', 'command'],
            });
          }

          return { message };
        },
      });

      coreSystem.commands.register({
        commandId: 'urn:qself:cmd:hello:peek:v1',
        version: '1.0.0',
        description: 'Demo non-mutating command (can optionally attempt forbidden writes for testing)',
        mutating: false,
        inputSchema: {
          type: 'object',
          properties: {
            attemptEnqueue: { type: 'boolean' },
          },
          additionalProperties: false,
        },
        outputSchema: {
          type: 'object',
          properties: {
            ok: { type: 'boolean' },
          },
          required: ['ok'],
          additionalProperties: false,
        },
        handler: async (input, commandCtx) => {
          if (input && input.attemptEnqueue === true) {
            await commandCtx.core.jobs.enqueue('qs.hello.run', { message: 'Hello from qs.hello (command)' });
          }
          return { ok: true };
        },
      });
    }

    coreSystem.jobs.register({
      name: 'qs.hello.run',
      handler: async (payload, jobCtx) => {
        const message =
          payload && typeof payload.message === 'string' && payload.message.trim().length > 0
            ? payload.message.trim()
            : 'Hello from qs.hello';

        if (payload && payload.violate === true) {
          // Deliberate capability violation: not declared in capabilities.dataAccess.write.
          await jobCtx.core.events.append({
            eventType: 'qs.hello.forbidden.v1',
            payload: { attempted: true },
            source: 'qs.hello',
          });
          return;
        }

        await jobCtx.core.events.append({
          eventType: 'qs.hello.greeting.v1',
          payload: { message },
          source: 'qs.hello',
          tags: ['hello'],
        });

        await jobCtx.core.events.query({
          eventTypes: ['qs.hello.greeting.v1'],
          limit: 10,
        });
      },
    });

    if (coreSystem.logging && typeof coreSystem.logging.info === 'function') {
      coreSystem.logging.info('qs.hello backend registered', { moduleId: ctx?.moduleId ?? 'qs.hello' });
    }
  },
};
