const API_PRODUCTOS = '/api/productos';
const API_VENTAS = '/api/ventas';

let productosCache = [];
let carrito = [];
let usuarioActual = null;

// ==================== ALERTAS Y NAVEGACIÓN DE PESTAÑAS ====================

function mostrarAlerta(msg, tipo = 'exito') {
    const alerta = document.getElementById('alerta');
    if (!alerta) return;
    alerta.textContent = msg;
    alerta.className = `alerta ${tipo === 'error' ? 'alerta-error' : 'alerta-exito'}`;
    alerta.classList.remove('oculto');
    setTimeout(() => {
        alerta.className = 'alerta oculto';
    }, 4500);
}

function cambiarPestana(nombreTab) {
    const esAdmin = usuarioActual && usuarioActual.rol === 'admin';
    if ((nombreTab === 'admin' || nombreTab === 'ventas') && !esAdmin) {
        mostrarAlerta('Acceso exclusivo para administradores.', 'error');
        cambiarPestana('login');
        return;
    }

    document.querySelectorAll('.tab-btn[data-tab]').forEach(b => {
        b.classList.toggle('active', b.dataset.tab === nombreTab);
    });
    document.querySelectorAll('.tab-content').forEach(c => {
        c.classList.toggle('active', c.id === `tab-${nombreTab}`);
    });

    if (nombreTab === 'admin') cargarProductos();
    if (nombreTab === 'ventas') {
        cargarProductos();
        cargarVentas();
    }
}

document.querySelectorAll('.tab-btn[data-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
        cambiarPestana(btn.dataset.tab);
    });
});

document.getElementById('ir-a-registro')?.addEventListener('click', (e) => {
    e.preventDefault();
    cambiarPestana('registro');
});

document.getElementById('ir-a-login')?.addEventListener('click', (e) => {
    e.preventDefault();
    cambiarPestana('login');
});

document.getElementById('ir-a-recuperar')?.addEventListener('click', (e) => {
    e.preventDefault();
    cambiarPestana('recuperar');
});

// ==================== SESIÓN, ROLES Y MI CUENTA ====================

async function verificarEstadoSesion() {
    const tabAdmin = document.getElementById('tab-admin-btn');
    const tabVentas = document.getElementById('tab-ventas-btn');
    const tabLogin = document.getElementById('tab-login-btn');
    const tabRegistro = document.getElementById('tab-registro-btn');
    const tabCuenta = document.getElementById('tab-cuenta-btn');

    try {
        const res = await fetch('/api/auth/me');
        if (!res.ok) throw new Error('No autenticado');
        const data = await res.json();
        usuarioActual = data.usuario;

        tabLogin.classList.add('oculto');
        tabRegistro.classList.add('oculto');
        tabCuenta.classList.remove('oculto');
        tabCuenta.textContent = `👤 ${usuarioActual.nombre}`;

        document.getElementById('perfil-nombre').textContent = usuarioActual.nombre;
        document.getElementById('perfil-email').textContent = usuarioActual.email;
        document.getElementById('perfil-rol').textContent = usuarioActual.rol === 'admin' ? 'Administrador' : 'Cliente';

        const esAdmin = usuarioActual.rol === 'admin';
        tabAdmin.classList.toggle('oculto', !esAdmin);
        tabVentas.classList.toggle('oculto', !esAdmin);

        if (esAdmin) {
            cargarVentas();
        }
    } catch {
        usuarioActual = null;
        tabLogin.classList.remove('oculto');
        tabRegistro.classList.remove('oculto');
        tabCuenta.classList.add('oculto');
        tabAdmin.classList.add('oculto');
        tabVentas.classList.add('oculto');
    }
}

// Registro
document.getElementById('form-registro')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
        const res = await fetch('/api/auth/registro', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                nombre: document.getElementById('reg-nombre').value.trim(),
                email: document.getElementById('reg-email').value.trim(),
                password: document.getElementById('reg-password').value
            })
        });
        const data = await res.json();
        if (!res.ok) {
            mostrarAlerta(data.mensaje || 'Error al registrar usuario', 'error');
            return;
        }
        mostrarAlerta(data.mensaje, 'exito');
        e.target.reset();
    } catch {
        mostrarAlerta('No se pudo conectar con el servidor', 'error');
    } finally {
        btn.disabled = false;
    }
});

// Inicio de sesión
document.getElementById('form-login')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
        const res = await fetch('/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: document.getElementById('login-email').value.trim(),
                password: document.getElementById('login-password').value
            })
        });
        const data = await res.json();
        if (!res.ok) {
            mostrarAlerta(data.mensaje || 'No fue posible iniciar sesión', 'error');
            return;
        }

        e.target.reset();
        await verificarEstadoSesion();
        mostrarAlerta(`Bienvenido, ${data.usuario.nombre}`, 'exito');

        if (data.usuario.rol === 'admin') {
            cambiarPestana('admin');
        } else {
            cambiarPestana('catalogo');
        }
    } catch {
        mostrarAlerta('No se pudo conectar con el servidor', 'error');
    } finally {
        btn.disabled = false;
    }
});

// Solicitar recuperación de contraseña olvidada
document.getElementById('form-olvide-password')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
        const res = await fetch('/api/auth/olvide-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: document.getElementById('rec-email').value.trim()
            })
        });
        const data = await res.json();
        mostrarAlerta(data.mensaje, res.ok ? 'exito' : 'error');
        if (res.ok) e.target.reset();
    } catch {
        mostrarAlerta('No se pudo conectar con el servidor', 'error');
    } finally {
        btn.disabled = false;
    }
});

// Guardar nueva contraseña desde el enlace del correo
document.getElementById('form-restablecer-password')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = document.getElementById('reset-token').value;
    const passwordNueva = document.getElementById('reset-pass-nueva').value;
    const confirmar = document.getElementById('reset-pass-confirmar').value;

    if (passwordNueva !== confirmar) {
        mostrarAlerta('Las contraseñas no coinciden.', 'error');
        return;
    }

    const btn = e.target.querySelector('button[type="submit"]');
    btn.disabled = true;

    try {
        const res = await fetch('/api/auth/restablecer-password', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token, passwordNueva })
        });
        const data = await res.json();
        mostrarAlerta(data.mensaje, res.ok ? 'exito' : 'error');
        if (res.ok) {
            e.target.reset();
            cambiarPestana('login');
        }
    } catch {
        mostrarAlerta('No se pudo conectar con el servidor', 'error');
    } finally {
        btn.disabled = false;
    }
});

// Cambiar contraseña (dentro de Mi Cuenta)
document.getElementById('form-cambiar-password')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const passwordActual = document.getElementById('pass-actual').value;
    const passwordNueva = document.getElementById('pass-nueva').value;
    const confirmar = document.getElementById('pass-confirmar').value;

    if (passwordNueva !== confirmar) {
        mostrarAlerta('La nueva contraseña y su confirmación no coinciden', 'error');
        return;
    }

    try {
        const res = await fetch('/api/auth/cambiar-password', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ passwordActual, passwordNueva })
        });
        const data = await res.json();
        if (!res.ok) {
            mostrarAlerta(data.mensaje || 'Error al actualizar contraseña', 'error');
            return;
        }
        mostrarAlerta(data.mensaje, 'exito');
        e.target.reset();
    } catch {
        mostrarAlerta('Error de conexión con el servidor', 'error');
    }
});

// Cerrar sesión
document.getElementById('btn-logout')?.addEventListener('click', async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    await verificarEstadoSesion();
    mostrarAlerta('Sesión cerrada correctamente', 'exito');
    cambiarPestana('catalogo');
});

// ==================== CATÁLOGO E INVENTARIO ====================

async function cargarProductos(queryString = '') {
    try {
        const res = await fetch(`${API_PRODUCTOS}${queryString}`);
        if (!res.ok) throw new Error('Error al consultar productos');
        const productos = await res.json();
        if (!queryString) productosCache = productos;

        renderCatalogo(productos);
        if (!queryString) {
            renderTablaInventario(productos);
            llenarSelectorVentas(productos);
        }
    } catch {
        mostrarAlerta('Error al conectar con la base de datos', 'error');
    }
}

function renderCatalogo(productos) {
    const grid = document.getElementById('grid-catalogo');
    if (!grid) return;

    if (!productos.length) {
        grid.innerHTML = '<p>No se encontraron productos con esos filtros.</p>';
        return;
    }

    grid.innerHTML = productos.map(p => `
        <div class="prod-card">
            <div>
                <img src="${p.imagen || 'https://images.pokemontcg.io/base1/back.png'}" alt="${p.nombre}">
                <span class="badge">${p.categoria}</span>
                ${p.rareza && p.rareza !== 'N/A' ? `<span class="badge">${p.rareza}</span>` : ''}
                <h3>${p.nombre}</h3>
            </div>
            <div>
                <div class="precio">$${Number(p.precio).toFixed(2)} MXN</div>
                <div class="${p.stock > 0 ? 'stock-ok' : 'stock-bajo'}">
                    ${p.stock > 0 ? `Disponibles: ${p.stock} uds.` : 'Agotado'}
                </div>
            </div>
        </div>
    `).join('');
}

function renderTablaInventario(productos) {
    const tbody = document.getElementById('tabla-inventario');
    if (!tbody) return;

    tbody.innerHTML = productos.map(p => {
        const bajoStock = p.stock < 5;
        return `
            <tr class="${bajoStock ? 'fila-alerta' : ''}">
                <td><strong>${p.nombre}</strong><br><small>${p.rareza || 'N/A'}</small></td>
                <td>${p.categoria}</td>
                <td>$${Number(p.precio).toFixed(2)}</td>
                <td>
                    ${p.stock} uds. 
                    ${bajoStock ? '<span class="stock-bajo">⚠️ Reponer</span>' : ''}
                </td>
                <td>
                    <button class="btn btn-edit" onclick="editarProducto('${p._id}')">Editar</button>
                    <button class="btn btn-danger" onclick="eliminarProducto('${p._id}')">X</button>
                </td>
            </tr>
        `;
    }).join('');
}

document.getElementById('btn-filtrar')?.addEventListener('click', () => {
    const params = new URLSearchParams();
    const nombre = document.getElementById('filtro-nombre').value.trim();
    const categoria = document.getElementById('filtro-categoria').value;
    const rareza = document.getElementById('filtro-rareza').value;
    const precioMax = document.getElementById('filtro-precio').value;

    if (nombre) params.append('nombre', nombre);
    if (categoria) params.append('categoria', categoria);
    if (rareza) params.append('rareza', rareza);
    if (precioMax) params.append('precioMax', precioMax);

    cargarProductos(`?${params.toString()}`);
});

document.getElementById('btn-limpiar-filtros')?.addEventListener('click', () => {
    document.getElementById('filtro-nombre').value = '';
    document.getElementById('filtro-categoria').value = '';
    document.getElementById('filtro-rareza').value = '';
    document.getElementById('filtro-precio').value = '';
    cargarProductos();
});

document.getElementById('form-producto')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('prod-id').value;
    const datos = {
        nombre: document.getElementById('prod-nombre').value.trim(),
        categoria: document.getElementById('prod-categoria').value,
        rareza: document.getElementById('prod-rareza').value,
        precio: Number(document.getElementById('prod-precio').value),
        stock: Number(document.getElementById('prod-stock').value),
        imagen: document.getElementById('prod-imagen').value.trim()
    };

    const url = id ? `${API_PRODUCTOS}/${id}` : API_PRODUCTOS;
    const method = id ? 'PUT' : 'POST';

    const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos)
    });

    if (res.ok) {
        mostrarAlerta(id ? 'Producto actualizado' : 'Producto registrado en Atlas');
        resetForm();
        cargarProductos();
    } else {
        const err = await res.json();
        mostrarAlerta(err.mensaje || 'Error al guardar el producto', 'error');
    }
});

async function editarProducto(id) {
    const res = await fetch(`${API_PRODUCTOS}/${id}`);
    const p = await res.json();

    document.getElementById('prod-id').value = p._id;
    document.getElementById('prod-nombre').value = p.nombre;
    document.getElementById('prod-categoria').value = p.categoria;
    document.getElementById('prod-rareza').value = p.rareza || 'N/A';
    document.getElementById('prod-precio').value = p.precio;
    document.getElementById('prod-stock').value = p.stock;
    document.getElementById('prod-imagen').value = p.imagen || '';

    document.getElementById('form-titulo').textContent = 'Editar Producto';
    document.getElementById('btn-guardar').textContent = 'Actualizar';
    document.getElementById('btn-cancelar').classList.remove('oculto');
}

async function eliminarProducto(id) {
    if (!confirm('¿Eliminar este producto del inventario?')) return;
    const res = await fetch(`${API_PRODUCTOS}/${id}`, { method: 'DELETE' });
    if (res.ok) {
        mostrarAlerta('Producto eliminado');
        cargarProductos();
    }
}

function resetForm() {
    document.getElementById('form-producto').reset();
    document.getElementById('prod-id').value = '';
    document.getElementById('form-titulo').textContent = 'Agregar Producto';
    document.getElementById('btn-guardar').textContent = 'Guardar';
    document.getElementById('btn-cancelar').classList.add('oculto');
}
document.getElementById('btn-cancelar')?.addEventListener('click', resetForm);

// ==================== VENTAS Y CARRITO ====================

function llenarSelectorVentas(productos) {
    const select = document.getElementById('venta-producto');
    if (!select) return;
    select.innerHTML = productos
        .filter(p => p.stock > 0)
        .map(p => `<option value="${p._id}">${p.nombre} ($${p.precio}) - Stock: ${p.stock}</option>`)
        .join('');
}

document.getElementById('btn-agregar-carrito')?.addEventListener('click', () => {
    const prodId = document.getElementById('venta-producto').value;
    const cantidad = Number(document.getElementById('venta-cantidad').value);
    const prod = productosCache.find(p => p._id === prodId);

    if (!prod || cantidad <= 0) return;
    if (cantidad > prod.stock) {
        return mostrarAlerta(`Solo hay ${prod.stock} unidades disponibles`, 'error');
    }

    const existente = carrito.find(item => item.productoId === prodId);
    if (existente) {
        if (existente.cantidad + cantidad > prod.stock) {
            return mostrarAlerta('Superas el stock disponible', 'error');
        }
        existente.cantidad += cantidad;
    } else {
        carrito.push({ productoId: prod._id, nombre: prod.nombre, precio: prod.precio, cantidad });
    }
    renderCarrito();
});

function renderCarrito() {
    const tbody = document.getElementById('carrito-body');
    if (!tbody) return;
    let total = 0;

    tbody.innerHTML = carrito.map((item, idx) => {
        const sub = item.precio * item.cantidad;
        total += sub;
        return `
            <tr>
                <td>${item.nombre}</td>
                <td>${item.cantidad}</td>
                <td>$${sub.toFixed(2)}</td>
                <td><button class="btn btn-danger" onclick="quitarDelCarrito(${idx})">X</button></td>
            </tr>
        `;
    }).join('');

    document.getElementById('venta-total').textContent = `$${total.toFixed(2)}`;
}

function quitarDelCarrito(index) {
    carrito.splice(index, 1);
    renderCarrito();
}

document.getElementById('btn-confirmar-venta')?.addEventListener('click', async () => {
    if (carrito.length === 0) return mostrarAlerta('Agrega productos antes de confirmar', 'error');

    const res = await fetch(API_VENTAS, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: carrito })
    });

    const data = await res.json();
    if (res.ok) {
        mostrarAlerta('¡Venta registrada y stock descontado!');
        carrito = [];
        renderCarrito();
        cargarProductos();
        cargarVentas();
    } else {
        mostrarAlerta(data.mensaje || 'Error al registrar venta', 'error');
    }
});

async function cargarVentas() {
    if (!usuarioActual || usuarioActual.rol !== 'admin') return;
    const res = await fetch(API_VENTAS);
    if (!res.ok) return;

    const ventas = await res.json();
    const contenedor = document.getElementById('historial-ventas');
    if (!contenedor) return;

    contenedor.innerHTML = ventas.map(v => {
        const listaItems = v.items || v.productos || [];
        return `
            <div class="venta-item">
                <strong>Fecha:</strong> ${new Date(v.fecha || v.createdAt).toLocaleString('es-MX')} <br>
                <strong>Artículos:</strong> ${listaItems.map(p => `${p.nombreProducto || p.nombre} (x${p.cantidad})`).join(', ')} <br>
                <strong>Total cobrado:</strong> $${Number(v.total).toFixed(2)} MXN
            </div>
        `;
    }).join('');
}

// ==================== INICIALIZACIÓN ====================

document.addEventListener('DOMContentLoaded', async () => {
    await cargarProductos();
    await verificarEstadoSesion();

    const params = new URLSearchParams(window.location.search);

    if (params.get('verificado') === '1') {
        mostrarAlerta('¡Tu correo ha sido verificado! Ya puedes iniciar sesión.', 'exito');
        window.history.replaceState({}, document.title, '/');
        cambiarPestana('login');
    }

    const resetToken = params.get('resetToken');
    if (resetToken) {
        document.getElementById('reset-token').value = resetToken;
        window.history.replaceState({}, document.title, '/');
        cambiarPestana('restablecer');
    }
});