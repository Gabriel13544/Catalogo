const API_URL = 'https://tienda-bikershop.onrender.com/productos';
// 🔑 CONTRASEÑA DE ADMINISTRADOR:
const CLAVE_CORRECTA = 'biker2026';

let listaProductos = [];

document.addEventListener('DOMContentLoaded', () => {
    // Validar contraseña antes de cargar el inventario
    if (!validarAccesoAdmin()) return;

    cargarProductosAdmin();

    const form = document.getElementById('form-producto');
    if (form) {
        form.addEventListener('submit', guardarProducto);
    }
});

// ==========================================
// 0. VERIFICACIÓN DE CONTRASEÑA
// ==========================================
function validarAccesoAdmin() {
    const autenticado = sessionStorage.getItem('adminAutenticado');

    if (autenticado === 'true') {
        return true;
    }

    const pass = prompt("🔒 Acceso Restringido\nIngresa la contraseña de administrador:");

    if (pass === CLAVE_CORRECTA) {
        sessionStorage.setItem('adminAutenticado', 'true');
        return true;
    } else {
        alert("❌ Contraseña incorrecta.");
        window.location.href = "index.html";
        return false;
    }
}

// ==========================================
// 1. CARGAR INVENTARIO DE PRODUCTOS
// ==========================================
function cargarProductosAdmin() {
    const contenedor = document.getElementById('lista-admin-productos');

    fetch(`${API_URL}/productos`)
        .then(res => res.json())
        .then(productos => {
            listaProductos = productos;
            renderizarInventario(listaProductos);
            actualizarSelectsFiltros();
        })
        .catch(err => {
            console.error('Error al obtener inventario:', err);
            if (contenedor) {
                contenedor.innerHTML = '<p style="color:red;">Error al conectar con el servidor.</p>';
            }
        });
}

// ACTUALIZAR MENÚS DESPLEGABLES DE CATEGORÍAS Y SUBCATEGORÍAS
function actualizarSelectsFiltros() {
    const selectCat = document.getElementById('select-categoria');
    const selectSub = document.getElementById('select-subcategoria');

    if (selectCat) {
        const categoriasUnicas = [...new Set(
            listaProductos
                .map(p => (p.categoria || p.seccion || '').trim())
                .filter(cat => cat !== '')
        )].sort();

        selectCat.innerHTML = '<option value="">-- Seleccionar categoría existente --</option>';
        categoriasUnicas.forEach(cat => {
            const option = document.createElement('option');
            option.value = cat;
            option.textContent = cat;
            selectCat.appendChild(option);
        });
    }

    if (selectSub) {
        const subcategoriasUnicas = [...new Set(
            listaProductos
                .map(p => (p.subcategoria || '').trim())
                .filter(sub => sub !== '')
        )].sort();

        selectSub.innerHTML = '<option value="">-- Seleccionar subcategoría existente --</option>';
        subcategoriasUnicas.forEach(sub => {
            const option = document.createElement('option');
            option.value = sub;
            option.textContent = sub;
            selectSub.appendChild(option);
        });
    }
}

function seleccionarCategoriaExistente(valor) {
    const inputCat = document.getElementById('prod-categoria');
    if (inputCat) inputCat.value = valor;
}

function seleccionarSubcategoriaExistente(valor) {
    const inputSub = document.getElementById('prod-subcategoria');
    if (inputSub) inputSub.value = valor;
}

// ==========================================
// 2. RENDERIZAR LISTA CON CATEGORÍA Y SUBCATEGORÍA
// ==========================================
function renderizarInventario(productos) {
    const contenedor = document.getElementById('lista-admin-productos');
    if (!contenedor) return;

    contenedor.innerHTML = '';

    if (productos.length === 0) {
        contenedor.innerHTML = '<p style="color: #777;">No hay productos registrados.</p>';
        return;
    }

    productos.forEach(prod => {
        const item = document.createElement('div');
        item.className = 'item-admin-producto';

        item.innerHTML = `
            <div style="flex: 1;">
                <strong>${prod.nombre}</strong> - <span style="color: #28a745; font-weight: bold;">$${parseFloat(prod.precio).toFixed(2)}</span>
                <div style="font-size: 12px; color: #666; margin-top: 4px;">
                    📂 <b>Categoría:</b> ${prod.categoria || prod.seccion || 'N/A'} |
                    🏷️ <b>Subcategoría:</b> ${prod.subcategoria || 'N/A'}
                </div>
            </div>
            <div style="display: flex; gap: 6px;">
                <button class="btn-editar" onclick="prepararEdicion('${prod.id}')">✏️ Editar</button>
                <button class="btn-eliminar" onclick="eliminarProducto('${prod.id}')">🗑️ Eliminar</button>
            </div>
        `;
        contenedor.appendChild(item);
    });
}

// ==========================================
// 3. FILTRAR INVENTARIO EN TIEMPO REAL
// ==========================================
function filtrarInventarioAdmin() {
    const query = document.getElementById('input-admin-buscar').value.toLowerCase().trim();
    const filtrados = listaProductos.filter(p =>
        p.nombre.toLowerCase().includes(query) ||
        (p.categoria && p.categoria.toLowerCase().includes(query)) ||
        (p.subcategoria && p.subcategoria.toLowerCase().includes(query))
    );
    renderizarInventario(filtrados);
}

// ==========================================
// 4. SUBIR IMAGEN (CONVERSIÓN A WEBP + VERCEL BLOB EN BACKEND)
// ==========================================
async function subirImagenOptimizada(file) {
    const formData = new FormData();
    formData.append('imagen', file);

    const res = await fetch(`${API_URL}/upload-imagen`, {
        method: 'POST',
        body: formData
    });

    if (!res.ok) {
        throw new Error('No se pudo subir y optimizar la imagen.');
    }

    const data = await res.json();
    if (!data.url) {
        throw new Error('El servidor no devolvió la URL de la imagen.');
    }

    return data.url;
}

// ==========================================
// 5. GUARDAR O ACTUALIZAR PRODUCTO
// ==========================================
async function guardarProducto(e) {
    e.preventDefault();

    const btnGuardar = document.getElementById('btn-guardar');
    const textoOriginalBtn = btnGuardar ? btnGuardar.innerText : '';

    try {
        if (btnGuardar) {
            btnGuardar.disabled = true;
            btnGuardar.innerText = 'Subiendo y guardando...';
        }

        const id = document.getElementById('prod-id').value;
        const nombre = document.getElementById('prod-nombre').value.trim();
        const precio = parseFloat(document.getElementById('prod-precio').value);
        const categoria = document.getElementById('prod-categoria').value.trim();
        const subcategoria = document.getElementById('prod-subcategoria').value.trim();
        const urlImagenInput = document.getElementById('prod-imagen-url').value.trim();
        const archivoImagenInput = document.getElementById('prod-imagen-file').files[0];

        let imagenFinal = urlImagenInput;

        if (archivoImagenInput) {
            imagenFinal = await subirImagenOptimizada(archivoImagenInput);
        }

        const payload = {
            nombre,
            precio,
            categoria,
            seccion: categoria,
            subcategoria,
            imagen: imagenFinal
        };

        const metodo = id ? 'PUT' : 'POST';
        const url = id ? `${API_URL}/productos/${id}` : `${API_URL}/productos`;

        const res = await fetch(url, {
            method: metodo,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!res.ok) throw new Error('Error al guardar el producto.');
        await res.json();

        alert(id ? '✅ Producto actualizado correctamente.' : '✅ Producto agregado al catálogo.');
        localStorage.setItem('actualizacionCatalogo', Date.now());

        resetearFormulario();
        cargarProductosAdmin();
    } catch (err) {
        console.error(err);
        alert('❌ Ocurrió un error al guardar el producto.');
    } finally {
        if (btnGuardar) {
            btnGuardar.disabled = false;
            btnGuardar.innerText = textoOriginalBtn;
        }
    }
}

// ==========================================
// 6. PREPARAR FORMULARIO PARA EDICIÓN
// ==========================================
function prepararEdicion(id) {
    const prod = listaProductos.find(p => p.id === id);
    if (!prod) return;

    const catActual = prod.categoria || prod.seccion || '';
    const subCatActual = prod.subcategoria || '';

    document.getElementById('prod-id').value = prod.id;
    document.getElementById('prod-nombre').value = prod.nombre;
    document.getElementById('prod-precio').value = prod.precio;
    document.getElementById('prod-categoria').value = catActual;
    document.getElementById('prod-subcategoria').value = subCatActual;
    document.getElementById('prod-imagen-url').value = prod.imagen || '';

    const selectCat = document.getElementById('select-categoria');
    if (selectCat) {
        const existe = Array.from(selectCat.options).some(opt => opt.value === catActual);
        selectCat.value = existe ? catActual : '';
    }

    const selectSub = document.getElementById('select-subcategoria');
    if (selectSub) {
        const existe = Array.from(selectSub.options).some(opt => opt.value === subCatActual);
        selectSub.value = existe ? subCatActual : '';
    }

    document.getElementById('titulo-form').innerText = '✏️ Editar Producto';
    document.getElementById('btn-guardar').innerText = 'Actualizar Producto';
    document.getElementById('btn-cancelar').style.display = 'inline-block';
}

// ==========================================
// 7. RESETEAR FORMULARIO
// ==========================================
function resetearFormulario() {
    document.getElementById('form-producto').reset();
    document.getElementById('prod-id').value = '';

    const selectCat = document.getElementById('select-categoria');
    if (selectCat) selectCat.value = '';

    const selectSub = document.getElementById('select-subcategoria');
    if (selectSub) selectSub.value = '';

    document.getElementById('titulo-form').innerText = '➕ Agregar Nuevo Producto';
    document.getElementById('btn-guardar').innerText = 'Guardar Producto';
    document.getElementById('btn-cancelar').style.display = 'none';
}

// ==========================================
// 8. ELIMINAR PRODUCTO
// ==========================================
function eliminarProducto(id) {
    if (!confirm('¿Estás seguro de que deseas eliminar este producto?')) return;

    fetch(`${API_URL}/productos/${id}`, {
        method: 'DELETE'
    })
    .then(res => {
        if (!res.ok) throw new Error('Error al eliminar');
        alert('🗑️ Producto eliminado.');
        localStorage.setItem('actualizacionCatalogo', Date.now());
        cargarProductosAdmin();
    })
    .catch(err => {
        console.error(err);
        alert('❌ No se pudo eliminar el producto.');
    });
        }
