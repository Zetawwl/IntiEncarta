#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <fcntl.h>
#include <unistd.h>

// Windows HeapAlloc wrappers
static void * __attribute__((stdcall)) my_GetProcessHeap(void) {
    return (void*)0x12345678;
}

static void * __attribute__((stdcall)) my_HeapAlloc(void *hHeap, unsigned int dwFlags, unsigned int dwBytes) {
    (void)hHeap; (void)dwFlags;
    return calloc(1, dwBytes);
}

static void * __attribute__((stdcall)) my_HeapReAlloc(void *hHeap, unsigned int dwFlags, void *lpMem, unsigned int dwBytes) {
    (void)hHeap; (void)dwFlags;
    return realloc(lpMem, dwBytes);
}

static int __attribute__((stdcall)) my_HeapFree(void *hHeap, unsigned int dwFlags, void *lpMem) {
    (void)hHeap; (void)dwFlags;
    free(lpMem);
    return 1;
}

static long __attribute__((stdcall)) my_InterlockedExchange(long *Target, long Value) {
    long old = *Target;
    *Target = Value;
    return old;
}

static void __attribute__((stdcall)) my_CriticalSection(void *cs) {
    (void)cs;
}

// Callbacks for 0x4549ee70
static int __attribute__((stdcall)) my_read_cb(void *user_ctx, void *dest_buf, unsigned int compressed_size, unsigned int compressed_offset) {
    const unsigned char *file_base = (const unsigned char *)user_ctx;
    memcpy(dest_buf, file_base + compressed_offset, compressed_size);
    return 0;
}

static int __attribute__((stdcall)) my_write_cb(void *user_ctx, const void *data, unsigned int len, unsigned int *bytes_written) {
    unsigned char *out_buf = (unsigned char *)user_ctx;
    memcpy(out_buf, data, len);
    if (bytes_written) *bytes_written = len;
    return 0;
}

typedef int (__attribute__((stdcall)) *pfn_init)(const void *dict_ptr, unsigned int dict_size, void **out_decompressor);
typedef int (__attribute__((stdcall)) *pfn_set_stream)(void *decompressor, const void *stream_ptr, unsigned int stream_size);
typedef int (__attribute__((stdcall)) *pfn_decompress_block)(
    void *decompressor,
    unsigned int block_num,
    void *read_cb,
    void *read_ctx,
    void *write_cb,
    void *write_ctx
);

int main(int argc, char **argv) {
    if (argc < 4) {
        fprintf(stderr, "Uso: %s <archivo.AKC> <MSENCDAT.DLL> <salida.bin>\n", argv[0]);
        return 1;
    }
    const char *akc_path = argv[1];
    const char *dll_path = argv[2];
    const char *out_path = argv[3];

    // 1. Mapear espacio de memoria virtual para MSENCDAT.DLL en su ImageBase 0x45480000
    void *base = mmap((void*)0x45480000, 0x40000, PROT_READ|PROT_WRITE|PROT_EXEC, MAP_PRIVATE|MAP_ANONYMOUS|MAP_FIXED, -1, 0);
    if (base != (void*)0x45480000) {
        perror("mmap 0x45480000");
        return 1;
    }

    // Cargar secciones de MSENCDAT.DLL en memoria
    FILE *fdll = fopen(dll_path, "rb");
    if (!fdll) {
        perror("Error abriendo MSENCDAT.DLL");
        return 1;
    }

    // .text: VMA 0x45481000, file offset 0x1000, size 0x22622
    fseek(fdll, 0x1000, SEEK_SET);
    if (fread((void*)0x45481000, 1, 0x22622, fdll) != 0x22622) {
        fprintf(stderr, "Error leyendo .text de DLL\n");
        fclose(fdll);
        return 1;
    }

    // .rdata: VMA 0x454a4000, file offset 0x24000, size 0x93a5
    fseek(fdll, 0x24000, SEEK_SET);
    if (fread((void*)0x454a4000, 1, 0x93a5, fdll) != 0x93a5) {
        fprintf(stderr, "Error leyendo .rdata de DLL\n");
        fclose(fdll);
        return 1;
    }

    // .data: VMA 0x454ae000, file offset 0x2e000, size 0x1000
    fseek(fdll, 0x2e000, SEEK_SET);
    if (fread((void*)0x454ae000, 1, 0x1000, fdll) != 0x1000) {
        fprintf(stderr, "Error leyendo .data de DLL\n");
        fclose(fdll);
        return 1;
    }
    fclose(fdll);

    // Redireccionar entradas IAT necesarias a funciones libc/nativas
    *(void**)0x454a4054 = (void*)my_HeapReAlloc;
    *(void**)0x454a4058 = (void*)my_HeapFree;
    *(void**)0x454a405c = (void*)my_GetProcessHeap;
    *(void**)0x454a4060 = (void*)my_HeapAlloc;
    *(void**)0x454a41a4 = (void*)my_InterlockedExchange;
    *(void**)0x454a41dc = (void*)my_CriticalSection;
    *(void**)0x454a41ec = (void*)my_CriticalSection;
    *(void**)0x454a41f0 = (void*)my_CriticalSection;
    *(void**)0x454a41f4 = (void*)my_CriticalSection;
    *(void**)0x454a44a4 = (void*)memcpy;

    // 2. Leer archivo .AKC completo a memoria
    FILE *fakc = fopen(akc_path, "rb");
    if (!fakc) {
        perror("Error abriendo archivo AKC");
        return 1;
    }
    fseek(fakc, 0, SEEK_END);
    long akc_size = ftell(fakc);
    fseek(fakc, 0, SEEK_SET);
    unsigned char *akc_buf = (unsigned char *)malloc(akc_size);
    if (!akc_buf) {
        fprintf(stderr, "Error asignando memoria para AKC (%ld bytes)\n", akc_size);
        fclose(fakc);
        return 1;
    }
    if (fread(akc_buf, 1, akc_size, fakc) != (size_t)akc_size) {
        fprintf(stderr, "Error leyendo datos de AKC\n");
        free(akc_buf);
        fclose(fakc);
        return 1;
    }
    fclose(fakc);

    // Parsear offsets de cabecera CKA
    if (memcmp(akc_buf, " CKA", 4) != 0) {
        fprintf(stderr, "Firma invalida de archivo AKC (esperado ' CKA')\n");
        free(akc_buf);
        return 1;
    }

    unsigned int u1 = *(unsigned int*)(akc_buf + 0x1c); // offset diccionario
    unsigned int u2 = *(unsigned int*)(akc_buf + 0x20); // tamaño diccionario
    unsigned int u3 = *(unsigned int*)(akc_buf + 0x24); // offset índice
    unsigned int u4 = *(unsigned int*)(akc_buf + 0x28); // tamaño índice

    pfn_init init_fn = (pfn_init)0x4549eb60;
    pfn_set_stream set_stream_fn = (pfn_set_stream)0x4549ec80;
    pfn_decompress_block decomp_fn = (pfn_decompress_block)0x4549ee70;

    void *decompressor = NULL;
    int res = init_fn(akc_buf + u1, u2, &decompressor);
    if (res != 0 || !decompressor) {
        fprintf(stderr, "Fallo al inicializar motor Dict (res=%d)\n", res);
        free(akc_buf);
        return 1;
    }

    res = set_stream_fn(decompressor, akc_buf + u3, u4);
    if (res != 0) {
        fprintf(stderr, "Fallo al asignar stream de índice a motor Dict (res=%d)\n", res);
        free(akc_buf);
        return 1;
    }

    // 3. Descomprimir todos los bloques secuenciales hacia archivo de salida
    FILE *fout = fopen(out_path, "wb");
    if (!fout) {
        perror("Error creando archivo de salida");
        free(akc_buf);
        return 1;
    }

    unsigned char block_buf[65536];
    int success_count = 0;
    for (unsigned int b = 0; b < 100000; b++) {
        memset(block_buf, 0, sizeof(block_buf));
        res = decomp_fn(decompressor, b, (void*)my_read_cb, (void*)akc_buf, (void*)my_write_cb, (void*)block_buf);
        if (res != 0) {
            // Código 6 indica fin natural del stream de bloques
            break;
        }
        fwrite(block_buf, 1, 32768, fout);
        success_count++;
    }
    fclose(fout);
    free(akc_buf);

    printf("[+] Descomprimidos exitosamente %d bloques (%d KB) -> %s\n",
           success_count, success_count * 32, out_path);
    return 0;
}
