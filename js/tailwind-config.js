tailwind.config = {
    darkMode: 'class',
    theme: {
        extend: {
            fontFamily: {
                heading: ['Outfit', 'sans-serif'],
                sans: ['IBM Plex Sans', 'sans-serif'],
                mono: ['JetBrains Mono', 'monospace']
            },
            colors: {
                brand: {
                    50: '#F4F6F9',
                    100: '#E2E8F0',
                    500: '#0B1B3D',
                    600: '#102A43',
                    700: '#C5A059',
                    900: '#0B1B3D',
                },
                navy: '#0B1B3D',
                slate: '#F4F6F9',
                charcoal: '#2C3E50',
                gold: '#C5A059',
                emerald: '#2E7D32',
                ochre: '#D97706',
                danger: '#B71C1C',
                panel: '#F4F6F9',
                border: '#E2E8F0',
                darkbg: '#0B1B3D',
                darkcard: '#F4F6F9',
                darkborder: '#E2E8F0'
            },
            borderRadius: {
                'institutional': '6px'
            }
        }
    }
}
