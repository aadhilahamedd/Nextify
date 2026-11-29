import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { resolveCarImage } from '../utils/carsStorage';
import Container from 'react-bootstrap/Container';
import Row from 'react-bootstrap/Row';
import Col from 'react-bootstrap/Col';
import { getPricingRulesAPI } from '../Services/allAPI';
import VehiclePricingDisplay from './pricing/VehiclePricingDisplay';
import { formatCarDayPriceForLang } from '../i18n/format';
import { useLanguage } from '../i18n/LanguageContext';
import { ArrowLeftIcon, ArrowRightIcon, BriefcaseIcon, UsersIcon } from './icons';

function Cardetails() {
  const { t, lang } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const car = location.state?.car;
  const [pricingRules, setPricingRules] = useState([]);

  useEffect(() => {
    getPricingRulesAPI().then((res) => {
      if (res?.status === 200) setPricingRules(res.data?.rules || []);
    });
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!car) {
      navigate('/carlist');
    }
  }, [car, navigate]);

  if (!car) return null;

  return (
    <div style={{ backgroundColor: '#0a0a0a', minHeight: '100vh', color: 'white', paddingTop: '120px', paddingBottom: '80px' }}>
      <Container>
        {/* Back button */}
        <button 
          onClick={() => navigate(-1)} 
          className="btn btn-link text-decoration-none text-light p-0 mb-4 d-flex align-items-center"
          style={{ fontSize: '0.9rem', letterSpacing: '1px' }}
        >
          <ArrowLeftIcon size={16} className="me-2" /> {t('details.back')}
        </button>

        <Row className="g-5 align-items-center mt-2">
          {/* Image Section */}
          <Col lg={7}>
            <div className="position-relative" style={{ borderRadius: '12px', overflow: 'hidden', backgroundColor: '#141414', border: '1px solid rgba(255,255,255,0.05)', boxShadow: '0 20px 40px rgba(0,0,0,0.5)' }}>
              <img 
                src={resolveCarImage(car)} 
                alt={car.name} 
                className="img-fluid w-100 car-details-photo" 
              />
              <div className="position-absolute top-0 start-0 m-4">
                <span className="badge bg-dark border border-secondary text-light fw-normal py-2 px-3 rounded-pill" style={{ letterSpacing: '1px' }}>
                  {car.type}
                </span>
              </div>
            </div>
          </Col>

          {/* Details Section */}
          <Col lg={5}>
            <div>
              <h1 className="display-4 fw-normal mb-2" style={{ fontFamily: 'Georgia, serif' }}>{car.name}</h1>
              {formatCarDayPriceForLang(car, lang, pricingRules) && (
                <p className="mb-3" style={{ color: '#f4f4f4', fontSize: '1.15rem', fontWeight: 600 }}>
                  {formatCarDayPriceForLang(car, lang, pricingRules)} <span style={{ color: '#888', fontWeight: 400, fontSize: '0.85rem' }}>{t('fleet.perDay')}</span>
                </p>
              )}
              <VehiclePricingDisplay rules={pricingRules} car={car} compact />
              
              <div style={{ width: '60px', height: '2px', backgroundColor: '#eeb012', marginBottom: '30px' }}></div>
              
              <p className="mb-4" style={{ color: '#a0a0a0', lineHeight: '1.8' }}>
                {t('details.desc', { name: car.name })}
              </p>

              <div className="d-flex flex-column gap-3 mb-5">
                <div className="d-flex align-items-center p-3 rounded" style={{ backgroundColor: '#141414', border: '1px solid rgba(255,255,255,0.05)', transition: 'background-color 0.3s' }}
                     onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1a1a'}
                     onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#141414'}>
                  <UsersIcon size={22} className="me-3" />
                  <div>
                    <p className="mb-0 text-uppercase" style={{ fontSize: '0.7rem', color: '#a0a0a0', letterSpacing: '1px' }}>{t('details.capacity')}</p>
                    <p className="mb-0 fw-semibold">{car.seats}</p>
                  </div>
                </div>
                
                <div className="d-flex align-items-center p-3 rounded" style={{ backgroundColor: '#141414', border: '1px solid rgba(255,255,255,0.05)', transition: 'background-color 0.3s' }}
                     onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#1a1a1a'}
                     onMouseLeave={(e) => e.currentTarget.style.backgroundColor = '#141414'}>
                  <BriefcaseIcon size={22} className="me-3" />
                  <div>
                    <p className="mb-0 text-uppercase" style={{ fontSize: '0.7rem', color: '#a0a0a0', letterSpacing: '1px' }}>{t('details.luggage')}</p>
                    <p className="mb-0 fw-semibold">{car.luggage}</p>
                  </div>
                </div>
              </div>

              <button 
                type="button"
                onClick={() => navigate('/booking', { state: { car } })}
                className="lux-btn lux-btn-lg"
              >
                {t('details.book')}
                <ArrowRightIcon size={16} />
              </button>
            </div>
          </Col>
        </Row>
      </Container>
    </div>
  )
}

export default Cardetails