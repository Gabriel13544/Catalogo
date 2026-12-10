const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const sharp = require('sharp');

const app = express();

// Configuración de Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Multer en memoria (máximo 10 MB por imagen)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype && file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error('Solo se permiten archivos de imagen.'));
        }
    }
});

// 🔐 CONTRASEÑA SECRETA DEL ADMINISTRADOR
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'biker2026';

// ==========================================
// CONEXIÓN A MONGODB Y DEFINICIÓN DE ESQUEMAS
// ==========================================
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/bikershop';

mongoose.connect(MONGODB_URI)
    .then(() => console.log('Conectado con éxito a la base de datos MongoDB.'))
    .catch(err => console.error('Error al conectar con MongoDB:', err.message));

// 1. Esquema y Modelo del Producto
const productoSchema = new mongoose.Schema({
    nombre: { type: String, required: true },
    precio: { type: Number, required: true },
    imagen: { type: String, default: '' },
    categoria: { type: String, default: '' },
    subcategoria: { type: String, default: '' },
    seccion: { type: String, default: 'A' },
    descripcion: { type: String, default: '' }
});
const Producto = mongoose.model('Producto', productoSchema);

// 2. Esquema y Modelo de las Secciones
const seccionSchema = new mongoose.Schema({
    nombre: { type: String, required: true, unique: true }
});
const Seccion = mongoose.model('Seccion', seccionSchema);

// ==========================================
// RUTA PARA SUBIR Y CONVERTIR A WEBP EN VERCEL BLOB
// ==========================================
app.post('/upload-imagen', upload.single('imagen'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No se recibió ninguna imagen.' });
        }

        if (!process.env.BLOB_READ_WRITE_TOKEN) {
            return res.status(500).json({ error: 'Falta configurar BLOB_READ_WRITE_TOKEN en el servidor.' });
        }

        // Convertir a WebP y limitar ancho máximo a 1200px manteniendo proporción
        const webpBuffer = await sharp(req.file.buffer)
            .resize({ width: 1200, withoutEnlargement: true })
            .webp({ quality: 80 })
            .toBuffer();

        const nombreBase = (req.file.originalname || 'producto')
            .replace(/\.[^/.]+$/, '')
            .toLowerCase()
            .replace(/[^a-z0-9-_]/g, '-')
            .slice(0, 40);

        const rutaEnBlob = `productos/${Date.now()}-${nombreBase}.webp`;

        const { put } = await import('@vercel/blob');
        const blob = await put(rutaEnBlob, webpBuffer, {
            access: 'public',
            contentType: 'image/webp',
            token: process.env.BLOB_READ_WRITE_TOKEN
        });

        return res.json({ url: blob.url });
    } catch (err) {
        console.error('Error al subir imagen a Vercel Blob:', err);
        return res.status(500).json({ error: err.message || 'Error al procesar y subir la imagen.' });
    }
});

// ==========================================
// RUTAS DE AUTENTICACIÓN
// ==========================================
app.post('/admin/login', (req, res) => {
    const { password } = req.body;
    if (password === ADMIN_PASSWORD) {
        return res.json({ success: true, message: 'Acceso concedido.' });
    } else {
        return res.status(401).json({ error: 'Contraseña incorrecta.' });
    }
});

// ==========================================
// RUTAS DEL API (SECCIONES)
// ==========================================
app.get('/secciones', async (req, res) => {
    try {
        const secciones = await Seccion.find();
        res.json(secciones.map(s => ({ id: s._id, nombre: s.nombre })));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/secciones', async (req, res) => {
    const { nombre } = req.body;
    if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio.' });

    try {
        const nuevaSeccion = new Seccion({ nombre });
        await nuevaSeccion.save();
        res.json({ id: nuevaSeccion._id, nombre: nuevaSeccion.nombre });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/secciones/:id', async (req, res) => {
    try {
        await Seccion.findByIdAndDelete(req.params.id);
        res.json({ message: 'Sección eliminada con éxito' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// RUTAS DEL API (PRODUCTOS)
// ==========================================
app.get('/productos', async (req, res) => {
    try {
        const productos = await Producto.find();

        const productosMapeados = productos.map(prod => ({
            id: prod._id,
            nombre: prod.nombre,
            precio: prod.precio,
            imagen: prod.imagen,
            categoria: prod.categoria || prod.seccion || 'General',
            subcategoria: prod.subcategoria || '',
            seccion: prod.seccion || prod.categoria || 'A',
            descripcion: prod.descripcion
        }));

        res.json(productosMapeados);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/productos', async (req, res) => {
    const { nombre, precio, imagen, categoria, seccion, subcategoria, descripcion } = req.body;

    if (!nombre || !precio) {
        return res.status(400).json({ error: 'El nombre y el precio son obligatorios.' });
    }

    const catFinal = categoria || seccion || 'A';

    try {
        const nuevoProducto = new Producto({
            nombre,
            precio: parseFloat(precio),
            imagen: imagen || '',
            categoria: catFinal,
            subcategoria: subcategoria || '',
            seccion: catFinal,
            descripcion: descripcion || ''
        });

        await nuevoProducto.save();

        res.json({
            id: nuevoProducto._id,
            nombre: nuevoProducto.nombre,
            precio: nuevoProducto.precio,
            imagen: nuevoProducto.imagen,
            categoria: nuevoProducto.categoria,
            subcategoria: nuevoProducto.subcategoria,
            seccion: nuevoProducto.seccion,
            descripcion: nuevoProducto.descripcion
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.put('/productos/:id', async (req, res) => {
    const { id } = req.params;
    const { nombre, precio, imagen, categoria, seccion, subcategoria, descripcion } = req.body;

    if (!nombre || !precio) {
        return res.status(400).json({ error: 'El nombre y el precio son obligatorios.' });
    }

    const catFinal = categoria || seccion || 'A';

    try {
        const productoActualizado = await Producto.findByIdAndUpdate(
            id,
            {
                nombre,
                precio: parseFloat(precio),
                imagen: imagen || '',
                categoria: catFinal,
                subcategoria: subcategoria || '',
                seccion: catFinal,
                descripcion: descripcion || ''
            },
            { new: true }
        );

        if (!productoActualizado) {
            return res.status(404).json({ error: 'No se encontró el producto.' });
        }

        res.json({ message: 'Producto actualizado con éxito', id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.delete('/productos/:id', async (req, res) => {
    const { id } = req.params;

    try {
        const productoEliminado = await Producto.findByIdAndDelete(id);

        if (!productoEliminado) {
            return res.status(404).json({ error: 'Producto no encontrado.' });
        }

        res.json({ message: 'Producto eliminado con éxito', id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// INICIO DEL SERVIDOR
const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log(`Servidor corriendo en el puerto ${PORT}`));
