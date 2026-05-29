/**
 * This is a API server
 */

import express, {
  type Request,
  type Response,
  type NextFunction,
} from 'express'
import cors from 'cors'
import path from 'path'
import dotenv from 'dotenv'
import { fileURLToPath } from 'url'
import authRoutes from './routes/auth.js'
import uploadRoutes from './routes/upload.js'
import trainRoutes from './routes/train.js'
import renderRoutes from './routes/render.js'
import modelRoutes from './routes/model.js'
import { checkPythonHealth } from './services/pythonClient.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

dotenv.config()

const app: express.Application = express()

app.use(cors())
app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ extended: true, limit: '50mb' }))

app.use('/api/upload', uploadRoutes)
app.use('/api/train', trainRoutes)
app.use('/api/render', renderRoutes)
app.use('/api/model', modelRoutes)
app.use('/api/auth', authRoutes)

app.get('/api/health', async (req: Request, res: Response) => {
  const pythonHealth = await checkPythonHealth()
  res.status(200).json({
    success: true,
    message: 'ok',
    pythonHealth,
  })
})

/**
 * error handler middleware
 */
app.use((error: Error, req: Request, res: Response, next: NextFunction) => {
  res.status(500).json({
    success: false,
    error: 'Server internal error',
  })
})

/**
 * 404 handler
 */
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'API not found',
  })
})

export default app
