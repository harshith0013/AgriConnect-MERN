import 'dotenv/config'
import { PrismaClient } from '@prisma/client'

// MongoDB's ordinary unique index treats missing and null emails as duplicates.
const db = new PrismaClient()
try {
  await db.$runCommandRaw({
    createIndexes: 'User',
    indexes: [{
      key: { email: 1 },
      name: 'unique_supplied_email',
      unique: true,
      partialFilterExpression: { email: { $type: 'string' } }
    }]
  })
} finally {
  await db.$disconnect()
}
